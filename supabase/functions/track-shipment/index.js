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

  let body;

  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON." }, 400, corsHeaders);
  }

  const trackingCode =
    typeof body?.trackingCode === "string"
      ? body.trackingCode.trim().toUpperCase()
      : "";

  if (!/^[A-Z]{4}-[A-F0-9]{16}$/.test(trackingCode)) {
    return jsonResponse(
      { error: "Enter a valid tracking reference." },
      400,
      corsHeaders,
    );
  }

  const database = getDatabaseConfig();

  if (!database) {
    console.error("Supabase server credentials are not configured.");
    return jsonResponse(
      { error: "Tracking is temporarily unavailable." },
      503,
      corsHeaders,
    );
  }

  const query = new URLSearchParams({
    select: "tracking_code,status,origin,destination,estimated_delivery,updated_at,events",
    tracking_code: `eq.${trackingCode}`,
    limit: "1",
  });
  let response;

  try {
    response = await fetch(
      `${database.url}/rest/v1/shipments?${query.toString()}`,
      {
        headers: databaseHeaders(database.serviceRoleKey),
      },
    );
  } catch {
    console.error("Could not reach the shipment database.");
    return jsonResponse(
      { error: "Tracking is temporarily unavailable." },
      503,
      corsHeaders,
    );
  }

  if (!response.ok) {
    console.error("Shipment lookup failed.", response.status);
    return jsonResponse(
      { error: "Tracking is temporarily unavailable." },
      503,
      corsHeaders,
    );
  }

  let records;

  try {
    records = await response.json();
  } catch {
    console.error("Shipment database returned invalid JSON.");
    return jsonResponse(
      { error: "Tracking is temporarily unavailable." },
      503,
      corsHeaders,
    );
  }

  if (!Array.isArray(records)) {
    console.error("Shipment database returned an invalid result.");
    return jsonResponse(
      { error: "Tracking is temporarily unavailable." },
      503,
      corsHeaders,
    );
  }

  const shipment = records[0];

  if (!shipment) {
    return jsonResponse({ error: "Tracking reference not found." }, 404, corsHeaders);
  }

  if (
    typeof shipment.status !== "string" ||
    typeof shipment.origin !== "string" ||
    typeof shipment.destination !== "string" ||
    typeof shipment.updated_at !== "string" ||
    !Array.isArray(shipment.events)
  ) {
    console.error("Shipment record is missing public tracking details.");
    return jsonResponse(
      { error: "Tracking is temporarily unavailable." },
      503,
      corsHeaders,
    );
  }

  const events = [];

  for (const event of shipment.events) {
    if (
      !event ||
      typeof event.status !== "string" ||
      typeof event.location !== "string" ||
      typeof event.updatedAt !== "string"
    ) {
      console.error("Shipment record contains an invalid tracking event.");
      return jsonResponse(
        { error: "Tracking is temporarily unavailable." },
        503,
        corsHeaders,
      );
    }

    events.push({
      status: event.status,
      location: event.location,
      updatedAt: event.updatedAt,
      ...(typeof event.description === "string"
        ? { description: event.description }
        : {}),
    });
  }

  return jsonResponse(
    {
      trackingNumber: shipment.tracking_code,
      status: shipment.status,
      origin: shipment.origin,
      destination: shipment.destination,
      estimatedDelivery: shipment.estimated_delivery,
      updatedAt: shipment.updated_at,
      events,
    },
    200,
    corsHeaders,
  );
});
