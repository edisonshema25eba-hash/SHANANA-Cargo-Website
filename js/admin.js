import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase.js";

const SESSION_KEY = "orenta-staff-session";
const PAGE_SIZE = 50;
const STATUS_OPTIONS = [
  "Request received",
  "Preparing shipment",
  "In transit",
  "Arrived at destination",
  "Out for delivery",
  "Delivered",
  "On hold",
];

const elements = {
  loginPanel: document.querySelector("[data-login-panel]"),
  loginForm: document.querySelector("[data-login-form]"),
  loginSubmit: document.querySelector("[data-login-submit]"),
  loginMessage: document.querySelector("[data-login-message]"),
  requestPasswordReset: document.querySelector("[data-request-password-reset]"),
  recoveryPanel: document.querySelector("[data-recovery-panel]"),
  recoveryForm: document.querySelector("[data-recovery-form]"),
  newPassword: document.querySelector("[data-new-password]"),
  confirmPassword: document.querySelector("[data-confirm-password]"),
  recoverySubmit: document.querySelector("[data-recovery-submit]"),
  recoveryMessage: document.querySelector("[data-recovery-message]"),
  backToLogin: document.querySelector("[data-back-to-login]"),
  dashboardPanel: document.querySelector("[data-dashboard-panel]"),
  sessionControls: document.querySelector("[data-session-controls]"),
  signOut: document.querySelector("[data-sign-out]"),
  listCount: document.querySelector("[data-list-count]"),
  listMessage: document.querySelector("[data-list-message]"),
  shipmentList: document.querySelector("[data-shipment-list]"),
  search: document.querySelector("[data-shipment-search]"),
  loadMore: document.querySelector("[data-load-more]"),
  emptySelection: document.querySelector("[data-empty-selection]"),
  shipmentDetails: document.querySelector("[data-shipment-details]"),
  detailCustomer: document.querySelector("[data-detail-customer]"),
  detailCode: document.querySelector("[data-detail-code]"),
  detailStatus: document.querySelector("[data-detail-status]"),
  shipmentFacts: document.querySelector("[data-shipment-facts]"),
  cargoBlock: document.querySelector("[data-cargo-block]"),
  detailCargo: document.querySelector("[data-detail-cargo]"),
  eventList: document.querySelector("[data-event-list]"),
  updateForm: document.querySelector("[data-update-form]"),
  updateStatus: document.querySelector("[data-update-status]"),
  updateLocation: document.querySelector("[data-update-location]"),
  updateEstimate: document.querySelector("[data-update-estimate]"),
  updateDescription: document.querySelector("[data-update-description]"),
  updateSubmit: document.querySelector("[data-update-submit]"),
  updateMessage: document.querySelector("[data-update-message]"),
};

let session = readSavedSession();
let shipments = [];
let hasMoreShipments = false;
let selectedTrackingCode = "";
let recoveryAccessToken = "";
let hasPasswordRecoveryLink = false;

elements.loginForm.addEventListener("submit", handleSignIn);
document.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
  toggle.addEventListener("click", () => togglePasswordVisibility(toggle));
});
elements.requestPasswordReset.addEventListener("click", handlePasswordResetRequest);
elements.recoveryForm.addEventListener("submit", handlePasswordUpdate);
elements.backToLogin.addEventListener("click", () => {
  clearSession();
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  showLogin();
});
elements.signOut.addEventListener("click", handleSignOut);
elements.search.addEventListener("input", renderShipmentList);
elements.loadMore.addEventListener("click", handleLoadMore);
elements.updateForm.addEventListener("submit", handleShipmentUpdate);

hasPasswordRecoveryLink =
  new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
recoveryAccessToken = readRecoveryToken();

if (hasPasswordRecoveryLink) {
  clearSession();
  showRecovery();
} else if (session) {
  showDashboard();
  loadShipmentPage(0, false).catch(handleDashboardError);
} else {
  showLogin();
}

async function handleSignIn(event) {
  event.preventDefault();
  setMessage(elements.loginMessage, "Signing in…");
  elements.loginSubmit.disabled = true;

  const formData = new FormData(elements.loginForm);
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  try {
    const authSession = await requestAuth("token?grant_type=password", {
      email,
      password,
    });
    session = saveSession(authSession);
    elements.loginForm.reset();
    showDashboard();
    await loadShipmentPage(0, false);
  } catch (error) {
    clearSession();
    showLogin(error.message);
  } finally {
    elements.loginSubmit.disabled = false;
  }
}

function togglePasswordVisibility(toggle) {
  const inputId = toggle.getAttribute("aria-controls");
  const input = inputId ? document.getElementById(inputId) : null;

  if (!(input instanceof HTMLInputElement)) {
    throw new Error("A password visibility control is missing its input.");
  }

  const isVisible = input.type === "text";
  input.type = isVisible ? "password" : "text";
  toggle.setAttribute("aria-label", isVisible ? "Show password" : "Hide password");
  toggle.setAttribute("aria-pressed", String(!isVisible));
  toggle.querySelector("[data-password-show-icon]").hidden = !isVisible;
  toggle.querySelector("[data-password-hide-icon]").hidden = isVisible;
}

async function handlePasswordResetRequest() {
  const emailInput = elements.loginForm.elements.namedItem("email");
  const email = String(emailInput.value || "").trim();

  if (!email || !emailInput.checkValidity()) {
    emailInput.reportValidity();
    return;
  }

  elements.requestPasswordReset.disabled = true;
  setMessage(elements.loginMessage, "Requesting a password reset…");

  try {
    const redirectTo = new URL("admin.html", window.location.href).toString();
    await requestPasswordReset(email, redirectTo);
    setMessage(
      elements.loginMessage,
      "If an account exists for that email, a reset link has been requested. Check your inbox and spam folder. If it does not arrive, ask your administrator to reset your password and check the email delivery settings.",
    );
  } catch (error) {
    console.error("Could not request a staff password reset:", error);
    setMessage(elements.loginMessage, error.message);
  } finally {
    elements.requestPasswordReset.disabled = false;
  }
}

async function handlePasswordUpdate(event) {
  event.preventDefault();

  if (!recoveryAccessToken) {
    setMessage(
      elements.recoveryMessage,
      "This reset link is invalid or expired. Request a new password reset email.",
    );
    elements.recoverySubmit.disabled = true;
    return;
  }

  const password = elements.newPassword.value;
  const confirmation = elements.confirmPassword.value;

  if (password !== confirmation) {
    setMessage(elements.recoveryMessage, "The passwords do not match.");
    elements.confirmPassword.focus();
    return;
  }

  elements.recoverySubmit.disabled = true;
  setMessage(elements.recoveryMessage, "Updating your password…");

  try {
    await updatePassword(recoveryAccessToken, password);
    recoveryAccessToken = "";
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    elements.recoveryForm.reset();
    elements.recoverySubmit.hidden = true;
    elements.backToLogin.hidden = false;
    setMessage(elements.recoveryMessage, "Password updated. You can now sign in with your new password.");
  } catch (error) {
    console.error("Could not update the staff password:", error);
    setMessage(elements.recoveryMessage, error.message);
  } finally {
    elements.recoverySubmit.disabled = false;
  }
}

async function handleSignOut() {
  const accessToken = session?.accessToken;
  clearSession();
  showLogin("You have signed out.");

  if (!accessToken) {
    return;
  }

  try {
    const response = await fetch(`${projectUrl()}/auth/v1/logout`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      setMessage(
        elements.loginMessage,
        "You have signed out on this device, but the server could not confirm sign-out.",
      );
    }
  } catch (error) {
    console.error("Could not confirm staff sign-out:", error);
    setMessage(
      elements.loginMessage,
      "You have signed out on this device, but the server could not confirm sign-out.",
    );
  }
}

async function handleLoadMore() {
  if (!hasMoreShipments) {
    return;
  }

  elements.loadMore.disabled = true;
  try {
    await loadShipmentPage(shipments.length, true);
  } catch (error) {
    handleDashboardError(error);
  } finally {
    elements.loadMore.disabled = false;
  }
}

async function handleShipmentUpdate(event) {
  event.preventDefault();

  const shipment = shipments.find(
    (item) => item.tracking_code === selectedTrackingCode,
  );

  if (!shipment) {
    setMessage(elements.updateMessage, "Select a shipment before saving an update.");
    return;
  }

  const formData = new FormData(elements.updateForm);
  const update = {
    action: "update",
    trackingCode: shipment.tracking_code,
    status: String(formData.get("status") || ""),
    location: String(formData.get("location") || "").trim(),
    estimatedDelivery: String(formData.get("estimatedDelivery") || ""),
    description: String(formData.get("description") || "").trim(),
  };

  setMessage(elements.updateMessage, "Saving shipment update…");
  elements.updateSubmit.disabled = true;

  try {
    await invokeAdminFunction(update);
    await loadShipmentPage(0, false);
    setMessage(elements.updateMessage, "Update saved. The tracking page now shows the latest details.");
  } catch (error) {
    handleDashboardError(error, elements.updateMessage);
  } finally {
    elements.updateSubmit.disabled = false;
  }
}

async function loadShipmentPage(offset, append) {
  setMessage(elements.listMessage, "Loading shipments…");
  elements.loadMore.hidden = true;

  const result = await invokeAdminFunction({ action: "list", offset });

  if (
    !result ||
    !Array.isArray(result.shipments) ||
    typeof result.hasMore !== "boolean"
  ) {
    throw new Error("The shipment list returned an unexpected response.");
  }

  if (append) {
    shipments = shipments.concat(result.shipments);
  } else {
    shipments = result.shipments;
  }

  hasMoreShipments = result.hasMore;
  elements.listCount.textContent = `Showing ${shipments.length} recent shipment${shipments.length === 1 ? "" : "s"}`;
  setMessage(elements.listMessage, "");
  elements.loadMore.hidden = !hasMoreShipments;

  if (
    selectedTrackingCode &&
    shipments.some((item) => item.tracking_code === selectedTrackingCode)
  ) {
    renderSelectedShipment();
  } else if (shipments.length > 0) {
    selectedTrackingCode = shipments[0].tracking_code;
    renderSelectedShipment();
  } else {
    selectedTrackingCode = "";
    showEmptySelection();
  }

  renderShipmentList();
}

async function invokeAdminFunction(payload) {
  const accessToken = await getValidAccessToken();
  let response;

  try {
    response = await fetch(`${projectUrl()}/functions/v1/manage-shipments`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    throw new Error("Could not reach the shipment service. Check your connection and try again.", {
      cause: error,
    });
  }

  const responseBody = await readJsonResponse(response);

  if (!response.ok) {
    const error = new Error(
      typeof responseBody?.error === "string"
        ? responseBody.error
        : "The shipment service could not complete the request.",
    );
    error.status = response.status;

    if (response.status === 401) {
      clearSession();
      error.message = "Your sign-in has expired. Please sign in again.";
    } else if (response.status === 403) {
      clearSession();
      error.message = "This account is not authorized to manage shipments.";
    }

    throw error;
  }

  return responseBody;
}

async function getValidAccessToken() {
  if (!session) {
    throw new Error("Please sign in to continue.");
  }

  if (session.expiresAt > Date.now() + 60_000) {
    return session.accessToken;
  }

  try {
    const refreshed = await requestAuth("token?grant_type=refresh_token", {
      refresh_token: session.refreshToken,
    });
    session = saveSession(refreshed);
    return session.accessToken;
  } catch (error) {
    clearSession();
    throw new Error("Your sign-in has expired. Please sign in again.", {
      cause: error,
    });
  }
}

async function requestAuth(path, payload) {
  let response;

  try {
    response = await fetch(`${projectUrl()}/auth/v1/${path}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    throw new Error("Could not reach sign-in. Check your connection and try again.", {
      cause: error,
    });
  }

  const body = await readJsonResponse(response);

  if (!response.ok) {
    throw new Error("Sign-in failed. Check your email and password or ask your administrator.");
  }

  return body;
}

async function requestPasswordReset(email, redirectTo) {
  let response;
  const recoveryUrl = new URL(`${projectUrl()}/auth/v1/recover`);
  recoveryUrl.searchParams.set("redirect_to", redirectTo);

  try {
    response = await fetch(recoveryUrl, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    });
  } catch (error) {
    throw new Error("Could not reach password recovery. Check your connection and try again.", {
      cause: error,
    });
  }

  if (!response.ok) {
    console.error("Password reset request failed.", response.status);
    throw new Error(
      response.status === 429
        ? "Too many reset requests. Wait a little and try again."
        : "Could not request a reset email. Please try again or ask your administrator to reset your password.",
    );
  }
}

async function updatePassword(accessToken, password) {
  let response;

  try {
    response = await fetch(`${projectUrl()}/auth/v1/user`, {
      method: "PUT",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
    });
  } catch (error) {
    throw new Error("Could not reach password recovery. Check your connection and try again.", {
      cause: error,
    });
  }

  if (!response.ok) {
    console.error("Staff password update failed.", response.status);
    throw new Error(
      response.status === 401 || response.status === 403
        ? "This reset link is invalid or expired. Request a new password reset email."
        : "Could not update your password. Check the password requirements and try again.",
    );
  }
}

async function readJsonResponse(response) {
  try {
    return await response.json();
  } catch (error) {
    throw new Error("The service returned an invalid response.", { cause: error });
  }
}

function saveSession(authSession) {
  const expiresIn = Number(authSession?.expires_in);

  if (
    typeof authSession?.access_token !== "string" ||
    typeof authSession?.refresh_token !== "string" ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    throw new Error("Sign-in returned an invalid session.");
  }

  const savedSession = {
    accessToken: authSession.access_token,
    refreshToken: authSession.refresh_token,
    expiresAt: Date.now() + expiresIn * 1000,
  };

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(savedSession));
  return savedSession;
}

function readSavedSession() {
  const savedValue = sessionStorage.getItem(SESSION_KEY);

  if (!savedValue) {
    return null;
  }

  try {
    const savedSession = JSON.parse(savedValue);

    if (
      typeof savedSession?.accessToken === "string" &&
      typeof savedSession?.refreshToken === "string" &&
      Number.isFinite(savedSession?.expiresAt)
    ) {
      return savedSession;
    }
  } catch (error) {
    console.error("Could not read the saved staff session:", error);
  }

  sessionStorage.removeItem(SESSION_KEY);
  return null;
}

function clearSession() {
  session = null;
  sessionStorage.removeItem(SESSION_KEY);
}

function projectUrl() {
  return SUPABASE_URL.replace(/\/+$/, "");
}

function readRecoveryToken() {
  const hash = new URLSearchParams(window.location.hash.slice(1));

  if (hash.get("type") !== "recovery") {
    return "";
  }

  const accessToken = hash.get("access_token") || "";
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  return accessToken;
}

function showLogin(message = "") {
  elements.loginPanel.hidden = false;
  elements.recoveryPanel.hidden = true;
  elements.dashboardPanel.hidden = true;
  elements.sessionControls.hidden = true;
  elements.loginForm.reset();
  elements.requestPasswordReset.disabled = false;
  recoveryAccessToken = "";
  hasPasswordRecoveryLink = false;
  setMessage(elements.loginMessage, message);
}

function showRecovery() {
  elements.loginPanel.hidden = true;
  elements.recoveryPanel.hidden = false;
  elements.dashboardPanel.hidden = true;
  elements.sessionControls.hidden = true;
  elements.recoveryForm.reset();
  elements.recoverySubmit.hidden = false;
  elements.recoverySubmit.disabled = false;
  elements.backToLogin.hidden = false;
  setMessage(
    elements.recoveryMessage,
    recoveryAccessToken
      ? ""
      : "This reset link is invalid or expired. Request a new password reset email.",
  );
  elements.recoverySubmit.disabled = !recoveryAccessToken;
}

function showDashboard() {
  elements.loginPanel.hidden = true;
  elements.recoveryPanel.hidden = true;
  elements.dashboardPanel.hidden = false;
  elements.sessionControls.hidden = false;
  setMessage(elements.loginMessage, "");
}

function handleDashboardError(error, messageElement = elements.listMessage) {
  if (error.status === 401 || error.status === 403 || !session) {
    showLogin(error.message);
    return;
  }

  console.error("Could not complete the shipment dashboard request:", error);
  setMessage(messageElement, error.message || "Could not load shipments. Please try again.");
}

function setMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function renderShipmentList() {
  const searchTerm = elements.search.value.trim().toLocaleLowerCase();
  const visibleShipments = shipments.filter((shipment) => {
    const searchableText = [
      shipment.customer_name,
      shipment.tracking_code,
      shipment.origin,
      shipment.destination,
      shipment.status,
    ]
      .filter((value) => typeof value === "string")
      .join(" ")
      .toLocaleLowerCase();

    return searchableText.includes(searchTerm);
  });

  elements.shipmentList.replaceChildren();

  if (visibleShipments.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "admin-message";
    emptyMessage.style.padding = "1.25rem";
    emptyMessage.style.color = "var(--color-muted)";
    emptyMessage.textContent = shipments.length
      ? "No loaded shipments match that search."
      : "No shipments have been submitted yet.";
    elements.shipmentList.append(emptyMessage);
    return;
  }

  for (const shipment of visibleShipments) {
    const card = document.createElement("button");
    card.className = "admin-shipment-card";
    card.type = "button";
    card.setAttribute(
      "aria-pressed",
      String(shipment.tracking_code === selectedTrackingCode),
    );
    card.addEventListener("click", () => {
      selectedTrackingCode = shipment.tracking_code;
      renderShipmentList();
      renderSelectedShipment();
    });

    const top = document.createElement("span");
    top.className = "admin-shipment-card__top";

    const name = document.createElement("span");
    name.className = "admin-shipment-card__name";
    name.textContent = shipment.customer_name;

    const status = createStatusBadge(shipment.status);
    top.append(name, status);

    const route = document.createElement("span");
    route.className = "admin-shipment-card__route";
    route.textContent = `${shipment.origin} → ${shipment.destination}`;

    const bottom = document.createElement("span");
    bottom.className = "admin-shipment-card__bottom";

    const code = document.createElement("span");
    code.className = "admin-shipment-card__code";
    code.textContent = shipment.tracking_code;

    const updated = document.createElement("span");
    updated.className = "admin-shipment-card__updated";
    updated.textContent = formatDate(shipment.updated_at, true);
    bottom.append(code, updated);

    card.append(top, route, bottom);
    elements.shipmentList.append(card);
  }
}

function renderSelectedShipment() {
  const shipment = shipments.find(
    (item) => item.tracking_code === selectedTrackingCode,
  );

  if (!shipment) {
    showEmptySelection();
    return;
  }

  elements.emptySelection.hidden = true;
  elements.shipmentDetails.hidden = false;
  elements.detailCustomer.textContent = shipment.customer_name;
  elements.detailCode.textContent = shipment.tracking_code;
  elements.detailStatus.textContent = shipment.status;
  elements.detailStatus.className = createStatusBadge(shipment.status).className;

  renderShipmentFacts(shipment);
  elements.detailCargo.textContent = shipment.cargo_details || "No cargo details provided.";
  elements.cargoBlock.hidden = !shipment.cargo_details;
  renderEventList(shipment.events);
  setUpdateForm(shipment);
  setMessage(elements.updateMessage, "");
}

function renderShipmentFacts(shipment) {
  elements.shipmentFacts.replaceChildren();
  appendFact(elements.shipmentFacts, "Route", `${shipment.origin} → ${shipment.destination}`);
  appendFact(elements.shipmentFacts, "Service", shipment.service || "Not specified");

  const phoneItem = document.createElement("div");
  const phoneTerm = document.createElement("dt");
  phoneTerm.textContent = "Customer phone";
  const phoneValue = document.createElement("dd");
  const phoneLink = document.createElement("a");
  phoneLink.href = `tel:${shipment.customer_phone.replace(/[^\d+]/g, "")}`;
  phoneLink.textContent = shipment.customer_phone;
  phoneValue.append(phoneLink);
  phoneItem.append(phoneTerm, phoneValue);
  elements.shipmentFacts.append(phoneItem);

  appendFact(
    elements.shipmentFacts,
    "Estimated delivery",
    shipment.estimated_delivery
      ? formatDate(shipment.estimated_delivery, false)
      : "Not set",
  );
  appendFact(elements.shipmentFacts, "Request received", formatDate(shipment.created_at, false));
  appendFact(elements.shipmentFacts, "Last updated", formatDate(shipment.updated_at, true));
}

function appendFact(list, label, value) {
  const item = document.createElement("div");
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = value;
  item.append(term, description);
  list.append(item);
}

function renderEventList(events) {
  elements.eventList.replaceChildren();

  if (!Array.isArray(events) || events.length === 0) {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = "No updates have been added yet.";
    item.append(text);
    elements.eventList.append(item);
    return;
  }

  for (const event of [...events].reverse()) {
    if (
      !event ||
      typeof event.status !== "string" ||
      typeof event.location !== "string" ||
      typeof event.updatedAt !== "string"
    ) {
      throw new Error("A shipment update is missing required details.");
    }

    const item = document.createElement("li");
    const title = document.createElement("strong");
    const meta = document.createElement("span");
    title.textContent = event.status;
    meta.textContent = `${event.location} · ${formatDate(event.updatedAt, true)}`;
    item.append(title, meta);

    if (typeof event.description === "string" && event.description) {
      const description = document.createElement("p");
      description.textContent = event.description;
      item.append(description);
    }

    elements.eventList.append(item);
  }
}

function setUpdateForm(shipment) {
  elements.updateStatus.replaceChildren();

  if (!STATUS_OPTIONS.includes(shipment.status)) {
    const existingStatus = document.createElement("option");
    existingStatus.value = shipment.status;
    existingStatus.textContent = `${shipment.status} (current)`;
    elements.updateStatus.append(existingStatus);
  }

  for (const status of STATUS_OPTIONS) {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = status;
    elements.updateStatus.append(option);
  }

  elements.updateStatus.value = shipment.status;
  elements.updateLocation.value = shipment.events.at(-1)?.location || "";
  elements.updateEstimate.value = shipment.estimated_delivery || "";
  elements.updateDescription.value = "";
}

function showEmptySelection() {
  elements.emptySelection.hidden = false;
  elements.shipmentDetails.hidden = true;
}

function createStatusBadge(status) {
  const badge = document.createElement("span");
  badge.className = "admin-status";

  if (status === "Delivered") {
    badge.classList.add("admin-status--delivered");
  } else if (status === "On hold") {
    badge.classList.add("admin-status--hold");
  }

  badge.textContent = status;
  return badge;
}

function formatDate(value, includeTime) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date not available";
  }

  const options = includeTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" };

  return new Intl.DateTimeFormat(undefined, options).format(date);
}
