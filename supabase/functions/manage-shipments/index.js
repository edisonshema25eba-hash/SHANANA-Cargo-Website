import {
  databaseHeaders,
  getCorsHeaders,
  getDatabaseConfig,
  jsonResponse,
} from "../_shared/http.js";

const PAGE_SIZE = 50;
const TRACKING_CODE_PATTERN = /^[A-Z]{4}-[A-F0-9]{16}$/;
const ALLOWED_STATUSES = new Set([
  "Request received",
  "Preparing shipment",
  "In transit",
  "Arrived at destination",
  "Out for delivery",
  "Delivered",
  "On hold",
]);

Deno.serve(async (request) => {
  const corsHeaders = getCorsHeaders(request);

  if (request.method === "OPTIONS") {
    return corsHeaders
      ? new Response("ok", { headers: corsHeaders })
      : new Response(null, { status: 403 });
  }

  if (!corsHeaders) {
    return jsonResponse({ error: "Origin not allowed." }, 403);
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, corsHeaders);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);

  if (contentLength > 16_384) {
    return jsonResponse({ error: "Request is too large." }, 413, corsHeaders);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON." }, 400, corsHeaders);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: "Request body must be a JSON object." }, 400, corsHeaders);
  }

  const database = getDatabaseConfig();

  if (!database) {
    console.error("Supabase server credentials are not configured.");
    return jsonResponse({ error: "Shipment management is temporarily unavailable." }, 503, corsHeaders);
  }

  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.match(/^Bearer\s+(\S+)$/i)?.[1];
  const apiKey = request.headers.get("apikey");

  if (!accessToken || !apiKey) {
    return jsonResponse({ error: "Please sign in to manage shipments." }, 401, corsHeaders);
  }

  const authorizationResult = await authorizeStaff(
    database.url,
    apiKey,
    accessToken,
  );

  if (!authorizationResult.ok) {
    return jsonResponse(
      { error: authorizationResult.error },
      authorizationResult.status,
      corsHeaders,
    );
  }

  if (body.action === "list") {
    const offset = Number(body.offset ?? 0);

    if (!Number.isInteger(offset) || offset < 0 || offset > 1_000_000) {
      return jsonResponse({ error: "Shipment page is invalid." }, 400, corsHeaders);
    }

    return await listShipments(database, offset, corsHeaders);
  }

  if (body.action === "update") {
    return await updateShipment(database, body, corsHeaders);
  }

  return jsonResponse({ error: "Choose a valid shipment action." }, 400, corsHeaders);
});

async function authorizeStaff(projectUrl, apiKey, accessToken) {
  const configuredEmails = (Deno.env.get("ADMIN_EMAILS") || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (configuredEmails.length === 0) {
    console.error("The shipment administrator email allowlist is not configured.");
    return {
      ok: false,
      status: 503,
      error: "Staff access has not been configured yet.",
    };
  }

  let response;

  try {
    response = await fetch(`${projectUrl}/auth/v1/user`, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    console.error("Could not verify the staff sign-in.");
    return {
      ok: false,
      status: 503,
      error: "Sign-in verification is temporarily unavailable.",
    };
  }

  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      status: 401,
      error: "Your sign-in has expired. Please sign in again.",
    };
  }

  if (!response.ok) {
    console.error("Staff sign-in verification failed.", response.status);
    return {
      ok: false,
      status: 503,
      error: "Sign-in verification is temporarily unavailable.",
    };
  }

  let user;

  try {
    user = await response.json();
  } catch {
    console.error("Staff sign-in verification returned invalid JSON.");
    return {
      ok: false,
      status: 503,
      error: "Sign-in verification is temporarily unavailable.",
    };
  }

  const email =
    typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  const emailVerified = Boolean(user?.email_confirmed_at || user?.confirmed_at);

  if (!email || !emailVerified || !configuredEmails.includes(email)) {
    return {
      ok: false,
      status: 403,
      error: "This account is not authorized to manage shipments.",
    };
  }

  return { ok: true };
}

async function listShipments(database, offset, corsHeaders) {
  const query = new URLSearchParams({
    select: "tracking_code,customer_name,customer_phone,service,origin,destination,status,estimated_delivery,cargo_details,created_at,updated_at,events",
    order: "updated_at.desc,created_at.desc",
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
  let response;

  try {
    response = await fetch(
      `${database.url}/rest/v1/shipments?${query.toString()}`,
      { headers: databaseHeaders(database.serviceRoleKey) },
    );
  } catch {
    console.error("Could not reach the shipment database.");
    return jsonResponse({ error: "Could not load shipments. Please try again." }, 503, corsHeaders);
  }

  if (!response.ok) {
    console.error("Shipment list request failed.", response.status);
    return jsonResponse({ error: "Could not load shipments. Please try again." }, 503, corsHeaders);
  }

  let shipments;

  try {
    shipments = await response.json();
  } catch {
    console.error("Shipment database returned invalid JSON.");
    return jsonResponse({ error: "Could not load shipments. Please try again." }, 503, corsHeaders);
  }

  if (
    !Array.isArray(shipments) ||
    shipments.some((shipment) => !isShipmentRecord(shipment))
  ) {
    console.error("Shipment database returned an invalid result.");
    return jsonResponse({ error: "Could not load shipments. Please try again." }, 503, corsHeaders);
  }

  return jsonResponse(
    {
      shipments,
      hasMore: shipments.length === PAGE_SIZE,
    },
    200,
    corsHeaders,
  );
}

async function updateShipment(database, body, corsHeaders) {
  const trackingCode =
    typeof body.trackingCode === "string"
      ? body.trackingCode.trim().toUpperCase()
      : "";
  const status = readText(body.status, 1, 80);
  const location = readText(body.location, 1, 120);
  const description = readText(body.description, 0, 500);
  const estimatedDelivery = readDate(body.estimatedDelivery);

  if (
    !TRACKING_CODE_PATTERN.test(trackingCode) ||
    !status ||
    !ALLOWED_STATUSES.has(status) ||
    !location ||
    description === null ||
    estimatedDelivery === undefined
  ) {
    return jsonResponse({ error: "Check the shipment update details and try again." }, 400, corsHeaders);
  }

  let response;

  try {
    response = await fetch(`${database.url}/rest/v1/rpc/admin_update_shipment`, {
      method: "POST",
      headers: databaseHeaders(database.serviceRoleKey),
      body: JSON.stringify({
        p_tracking_code: trackingCode,
        p_status: status,
        p_location: location,
        p_description: description || null,
        p_estimated_delivery: estimatedDelivery,
      }),
    });
  } catch {
    console.error("Could not save the shipment update.");
    return jsonResponse({ error: "Could not save the update. Please try again." }, 503, corsHeaders);
  }

  if (!response.ok) {
    console.error("Shipment update request failed.", response.status);
    return jsonResponse({ error: "Could not save the update. Please try again." }, 503, corsHeaders);
  }

  let updated;

  try {
    updated = await response.json();
  } catch {
    console.error("Shipment update returned invalid JSON.");
    return jsonResponse({ error: "Could not confirm the update. Refresh and check the shipment." }, 503, corsHeaders);
  }

  if (updated !== true) {
    return jsonResponse({ error: "That shipment could not be found." }, 404, corsHeaders);
  }

  return jsonResponse({ updated: true }, 200, corsHeaders);
}

function readText(value, minimumLength, maximumLength) {
  if (typeof value !== "string") {
    return null;
  }

  const normalizedValue = value.trim();

  if (
    normalizedValue.length < minimumLength ||
    normalizedValue.length > maximumLength
  ) {
    return null;
  }

  return normalizedValue;
}

function isShipmentRecord(shipment) {
  return Boolean(
    shipment &&
      typeof shipment.tracking_code === "string" &&
      typeof shipment.customer_name === "string" &&
      typeof shipment.customer_phone === "string" &&
      typeof shipment.service === "string" &&
      typeof shipment.origin === "string" &&
      typeof shipment.destination === "string" &&
      typeof shipment.status === "string" &&
      (shipment.estimated_delivery === null ||
        typeof shipment.estimated_delivery === "string") &&
      typeof shipment.cargo_details === "string" &&
      typeof shipment.created_at === "string" &&
      typeof shipment.updated_at === "string" &&
      Array.isArray(shipment.events) &&
      shipment.events.every(
        (event) =>
          event &&
          typeof event.status === "string" &&
          typeof event.location === "string" &&
          typeof event.updatedAt === "string" &&
          (event.description === undefined ||
            typeof event.description === "string"),
      ),
  );
}

function readDate(value) {
  if (value === "") {
    return null;
  }

  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return undefined;
  }

  return value;
}
