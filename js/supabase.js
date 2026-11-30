const SUPABASE_URL = "";
const SUPABASE_ANON_KEY = "";

export function hasSupabaseConfig() {
  return Boolean(SUPABASE_URL.trim() && SUPABASE_ANON_KEY.trim());
}

export async function invokeSupabaseFunction(functionName, payload) {
  if (!hasSupabaseConfig()) {
    throw new Error("Supabase has not been configured.");
  }

  const projectUrl = SUPABASE_URL.replace(/\/+$/, "");
  const response = await fetch(
    `${projectUrl}/functions/v1/${encodeURIComponent(functionName)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify(payload),
    },
  );
  let responseBody;

  try {
    responseBody = await response.json();
  } catch {
    throw new Error("The shipment service returned an invalid response.");
  }

  if (!response.ok) {
    const error = new Error(
      typeof responseBody.error === "string"
        ? responseBody.error
        : "The shipment service could not complete the request.",
    );
    error.status = response.status;
    throw error;
  }

  return responseBody;
}
