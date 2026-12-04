import {
  databaseHeaders,
  getCorsHeaders,
  getDatabaseConfig,
  jsonResponse,
} from "../_shared/http.js";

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

  const name = readText(body.name, 1, 100);
  const phone = readText(body.phone, 5, 40);
  const service = readText(body.service, 1, 80);
  const timing = readText(body.timing, 0, 100) ?? "";
  const origin = readText(body.origin, 1, 120);
  const destination = readText(body.destination, 1, 120);
  const cargoDetails = readText(body.cargo, 1, 2000);
  const originCountryCode = readCountryCode(body.originCountryCode);
  const destinationCountryCode = readCountryCode(body.destinationCountryCode);

  if (
    !name ||
    !phone ||
    !service ||
    timing === null ||
    !origin ||
    !destination ||
    !cargoDetails ||
    !originCountryCode ||
    !destinationCountryCode ||
    body.consent !== true
  ) {
    return jsonResponse(
      { error: "Complete the required fields and accept the privacy notice." },
      400,
      corsHeaders,
    );
  }

  const database = getDatabaseConfig();

  if (!database) {
    console.error("Supabase server credentials are not configured.");
    return jsonResponse(
      { error: "Shipment requests are temporarily unavailable." },
      503,
      corsHeaders,
    );
  }

  const now = new Date().toISOString();
  const record = {
    origin_country_code: originCountryCode,
    destination_country_code: destinationCountryCode,
    origin,
    destination,
    customer_name: name,
    customer_phone: phone,
    service,
    timing,
    cargo_details: cargoDetails,
    consented_at: now,
    status: "Request received",
    events: [
      {
        status: "Request received",
        location: `${origin} to ${destination}`,
        updatedAt: now,
        description: "Cargo request submitted to ORENTA.",
      },
    ],
  };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const trackingCode =
      `${originCountryCode}${destinationCountryCode}-${generateRandomSuffix()}`;
    let response;

    try {
      response = await fetch(`${database.url}/rest/v1/shipments`, {
        method: "POST",
        headers: {
          ...databaseHeaders(database.serviceRoleKey),
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ ...record, tracking_code: trackingCode }),
      });
    } catch {
      console.error("Could not reach the shipment database.");
      return jsonResponse(
        { error: "Shipment requests are temporarily unavailable." },
        503,
        corsHeaders,
      );
    }

    if (response.status === 409) {
      continue;
    }

    if (!response.ok) {
      console.error("Shipment database rejected a request.", response.status);
      return jsonResponse(
        { error: "We couldn't save your request. Please try again." },
        503,
        corsHeaders,
      );
    }

    return jsonResponse(
      {
        trackingCode,
        status: "Request received",
        createdAt: now,
      },
      201,
      corsHeaders,
    );
  }

  console.error("Could not generate a unique shipment reference.");
  return jsonResponse(
    { error: "We couldn't create a unique tracking reference. Please try again." },
    503,
    corsHeaders,
  );
});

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

function readCountryCode(value) {
  if (typeof value !== "string") {
    return null;
  }

  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

function generateRandomSuffix() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}
