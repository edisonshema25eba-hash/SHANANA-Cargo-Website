import { initializeNavigation } from "./navigation.js";
import {
  hasSupabaseConfig,
  invokeSupabaseFunction,
} from "./supabase.js";
import { COUNTRIES } from "./countries.js";

export function initializeHomepage() {
  initializeNavigation();
  initializeHeroSlideshow();
  initializeCargoTracking();
  initializeQuoteRequest();
  initializeCoverageExplorer();
  initializePartnerCardAnimations();

  const year = document.querySelector("[data-current-year]");

  if (!year) {
    throw new Error("The footer year placeholder was not loaded.");
  }

  year.textContent = String(new Date().getFullYear());
}

function initializeCargoTracking() {
  const form = document.querySelector("[data-tracking-form]");

  if (!form) {
    return;
  }

  const result = document.querySelector("[data-tracking-result]");
  const messageElement = result?.querySelector("[data-tracking-message]");
  const detailsElement = result?.querySelector("[data-tracking-details]");
  const contactLink = result?.querySelector("[data-tracking-contact]");
  const submitButton = form.querySelector('button[type="submit"]');

  if (
    !result ||
    !messageElement ||
    !detailsElement ||
    !contactLink ||
    !submitButton
  ) {
    throw new Error("The cargo tracking form is missing required result elements.");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const trackingNumber = String(formData.get("trackingNumber") || "").trim();

    if (!trackingNumber) {
      result.hidden = false;
      result.dataset.state = "error";
      result.setAttribute("aria-busy", "false");
      messageElement.textContent = "Enter your tracking or reference number.";
      detailsElement.replaceChildren();
      contactLink.hidden = true;
      return;
    }

    const whatsappMessage = [
      "Hello ORENTA, I would like an update on my cargo.",
      "",
      `Tracking/reference number: ${trackingNumber}`,
    ].join("\n");

    contactLink.href =
      `https://wa.me/250787051227?text=${encodeURIComponent(whatsappMessage)}`;
    contactLink.hidden = false;
    result.hidden = false;
    result.setAttribute("aria-busy", "true");
    messageElement.textContent = "Checking shipment status…";
    detailsElement.replaceChildren();
    submitButton.disabled = true;

    if (!hasSupabaseConfig()) {
      result.dataset.state = "unavailable";
      result.setAttribute("aria-busy", "false");
      messageElement.textContent =
        "Online tracking isn't connected yet. Contact ORENTA to check your shipment.";
      submitButton.disabled = false;
      return;
    }

    try {
      const shipment = await invokeSupabaseFunction("track-shipment", {
        trackingCode: trackingNumber.toUpperCase(),
      });

      renderTrackingShipment(shipment, messageElement, detailsElement);
      result.dataset.state = "found";
    } catch (error) {
      if (error.status === 404) {
        messageElement.textContent =
          "We couldn't find that reference. Check the number or ask ORENTA for help.";
        result.dataset.state = "not-found";
      } else {
        console.error("Could not retrieve cargo tracking data:", error);
        messageElement.textContent =
          "Tracking is temporarily unavailable. Please try again or contact ORENTA.";
        detailsElement.replaceChildren();
        result.dataset.state = "error";
      }
    } finally {
      result.setAttribute("aria-busy", "false");
      submitButton.disabled = false;
    }
  });
}

function renderTrackingShipment(shipment, messageElement, detailsElement) {
  if (
    typeof shipment.status !== "string" ||
    typeof shipment.origin !== "string" ||
    typeof shipment.destination !== "string" ||
    typeof shipment.updatedAt !== "string" ||
    !Array.isArray(shipment.events)
  ) {
    throw new Error("A shipment record is missing required tracking details.");
  }

  messageElement.textContent = `Shipment ${shipment.trackingNumber} found.`;
  detailsElement.replaceChildren();

  const status = document.createElement("h3");
  status.className = "tracking-result__status";
  status.textContent = shipment.status;

  const updatedAt = document.createElement("p");
  updatedAt.className = "tracking-result__updated";
  updatedAt.textContent = `Last updated ${formatTrackingDate(shipment.updatedAt, true)}`;

  detailsElement.append(status, updatedAt);

  const route = document.createElement("dl");
  route.className = "tracking-result__route";
  appendTrackingDetail(route, "From", shipment.origin);
  appendTrackingDetail(route, "To", shipment.destination);

  if (typeof shipment.estimatedDelivery === "string" && shipment.estimatedDelivery) {
    appendTrackingDetail(
      route,
      "Estimated delivery",
      formatTrackingDate(shipment.estimatedDelivery, false),
    );
  }

  detailsElement.append(route);

  if (shipment.events.length > 0) {
    const timelineHeading = document.createElement("h4");
    timelineHeading.className = "tracking-result__timeline-heading";
    timelineHeading.textContent = "Shipment journey";

    const timeline = document.createElement("ol");
    timeline.className = "tracking-timeline";

    for (const event of shipment.events) {
      if (
        !event ||
        typeof event.status !== "string" ||
        typeof event.location !== "string" ||
        typeof event.updatedAt !== "string"
      ) {
        throw new Error("A shipment event is missing required tracking details.");
      }

      const item = document.createElement("li");
      item.className = "tracking-timeline__event";

      const eventStatus = document.createElement("strong");
      eventStatus.textContent = event.status;

      const eventMeta = document.createElement("span");
      eventMeta.textContent =
        `${event.location} · ${formatTrackingDate(event.updatedAt, true)}`;

      item.append(eventStatus, eventMeta);

      if (typeof event.description === "string" && event.description) {
        const description = document.createElement("p");
        description.textContent = event.description;
        item.append(description);
      }

      timeline.append(item);
    }

    detailsElement.append(timelineHeading, timeline);
  }
}

function appendTrackingDetail(list, label, value) {
  const item = document.createElement("div");
  const term = document.createElement("dt");
  const description = document.createElement("dd");

  term.textContent = label;
  description.textContent = value;
  item.append(term, description);
  list.append(item);
}

function formatTrackingDate(value, includeTime) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid tracking date: ${value}`);
  }

  const options = includeTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" };

  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function initializeHeroSlideshow() {
  const slideshow = document.querySelector("[data-hero-slideshow]");
  const controls = document.querySelector("[data-hero-controls]");

  if (!slideshow || !controls) {
    return;
  }

  const slides = Array.from(slideshow.querySelectorAll("[data-hero-slide]"));
  const indicators = Array.from(
    controls.querySelectorAll("[data-hero-slide-to]"),
  );

  if (slides.length < 2 || indicators.length !== slides.length) {
    return;
  }

  const motionPreference = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  let activeIndex = slides.findIndex((slide) =>
    slide.classList.contains("is-active"),
  );
  let pointerWithinControls = false;
  let keyboardFocusWithinControls = false;
  let timerId;

  if (activeIndex < 0) {
    activeIndex = 0;
  }

  function showSlide(index) {
    activeIndex = (index + slides.length) % slides.length;

    slides.forEach((slide, slideIndex) => {
      slide.classList.toggle("is-active", slideIndex === activeIndex);
    });

    indicators.forEach((indicator, slideIndex) => {
      indicator.setAttribute(
        "aria-current",
        String(slideIndex === activeIndex),
      );
    });
  }

  function resetTimer() {
    window.clearInterval(timerId);

    if (
      !motionPreference.matches &&
      !pointerWithinControls &&
      !keyboardFocusWithinControls &&
      !document.hidden
    ) {
      timerId = window.setInterval(() => showSlide(activeIndex + 1), 6500);
    }
  }

  function navigateToSlide(index) {
    showSlide(index);
    resetTimer();
  }

  indicators.forEach((indicator, index) => {
    indicator.addEventListener("click", () => navigateToSlide(index));
  });

  controls.addEventListener("pointerenter", () => {
    pointerWithinControls = true;
    resetTimer();
  });
  controls.addEventListener("pointerleave", () => {
    pointerWithinControls = false;
    resetTimer();
  });
  controls.addEventListener("focusin", () => {
    keyboardFocusWithinControls =
      controls.querySelector(":focus-visible") !== null;
    resetTimer();
  });
  controls.addEventListener("focusout", () => {
    window.requestAnimationFrame(() => {
      keyboardFocusWithinControls =
        controls.querySelector(":focus-visible") !== null;
      resetTimer();
    });
  });

  document.addEventListener("visibilitychange", resetTimer);

  if (typeof motionPreference.addEventListener === "function") {
    motionPreference.addEventListener("change", resetTimer);
  }

  showSlide(activeIndex);
  resetTimer();
}

function initializeQuoteRequest() {
  const form = document.querySelector("[data-quote-form]");

  if (!form) {
    return;
  }

  const status = form.querySelector("[data-quote-status]");
  const whatsappLink = form.querySelector("[data-quote-whatsapp-link]");
  const submitButton = form.querySelector("[data-quote-submit]");
  const originCountryPicker = form.querySelector(
    '[aria-controls="origin-country-options"]',
  );
  const destinationCountryPicker = form.querySelector(
    '[aria-controls="destination-country-options"]',
  );

  if (
    !status ||
    !whatsappLink ||
    !submitButton ||
    !(originCountryPicker instanceof HTMLInputElement) ||
    !(destinationCountryPicker instanceof HTMLInputElement)
  ) {
    throw new Error("The quote form is missing required elements.");
  }

  initializeCountryPicker(originCountryPicker);
  initializeCountryPicker(destinationCountryPicker);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const request = {
      name: String(formData.get("name") || "").trim(),
      phone: String(formData.get("customerPhone") || "").trim(),
      service: String(formData.get("service") || "").trim(),
      timing: String(formData.get("timing") || "").trim(),
      originCountryCode: String(formData.get("originCountryCode") || "")
        .trim()
        .toUpperCase(),
      destinationCountryCode: String(
        formData.get("destinationCountryCode") || "",
      )
        .trim()
        .toUpperCase(),
      originCountryName: String(formData.get("originCountryName") || ""),
      destinationCountryName: String(
        formData.get("destinationCountryName") || "",
      ),
      origin: String(formData.get("origin") || "").trim(),
      destination: String(formData.get("destination") || "").trim(),
      cargo: String(formData.get("cargo") || "").trim(),
      consent: formData.get("consent") === "on",
    };

    status.hidden = false;
    status.setAttribute("aria-busy", "true");
    whatsappLink.hidden = true;
    submitButton.disabled = true;

    if (!hasSupabaseConfig()) {
      status.textContent =
        "Secure request storage isn't connected yet, so no tracking code was created. You can still contact ORENTA on WhatsApp.";
      whatsappLink.href = buildQuoteWhatsAppUrl(request);
      whatsappLink.hidden = false;
      status.setAttribute("aria-busy", "false");
      submitButton.disabled = false;
      return;
    }

    status.textContent = "Saving your request securely…";

    try {
      const result = await invokeSupabaseFunction(
        "create-shipment-request",
        request,
      );

      if (typeof result.trackingCode !== "string") {
        throw new Error("The request service did not return a tracking code.");
      }

      status.textContent =
        `Request saved. Your tracking reference is ${result.trackingCode}.`;
      whatsappLink.href = buildQuoteWhatsAppUrl(request, result.trackingCode);
      whatsappLink.hidden = false;
    } catch (error) {
      console.error("Could not save the cargo request:", error);
      status.textContent =
        "We couldn't save your request or create a tracking code. Please try again, or contact ORENTA directly.";
      whatsappLink.href = buildQuoteWhatsAppUrl(request);
      whatsappLink.hidden = false;
    } finally {
      status.setAttribute("aria-busy", "false");
      submitButton.disabled = false;
    }
  });
}

function initializeCountryPicker(input) {
  const picker = input.closest("[data-country-picker]");
  const codeInput = picker?.querySelector("[data-country-code]");
  const options = picker?.querySelector("[data-country-options]");
  const emptyMessage = picker?.querySelector("[data-country-empty]");

  if (
    !picker ||
    !(codeInput instanceof HTMLInputElement) ||
    !options ||
    !emptyMessage
  ) {
    throw new Error("A country picker is missing required elements.");
  }

  const sortedCountries = [...COUNTRIES].sort(([, leftName], [, rightName]) =>
    leftName.localeCompare(rightName, "en"),
  );
  const countriesByCode = new Map(sortedCountries);
  const featuredCountries = ["CN", "IN", "AE", "CD", "RW", "UG"]
    .map((code) => [code, countriesByCode.get(code)])
    .filter(([, name]) => name);
  let matches = [];
  let activeIndex = -1;

  function closeOptions() {
    options.hidden = true;
    emptyMessage.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = -1;
  }

  function selectCountry(country) {
    input.value = country[1];
    codeInput.value = country[0];
    input.setCustomValidity("");
    closeOptions();
  }

  function setActiveOption(index) {
    if (matches.length === 0) {
      return;
    }

    activeIndex = Math.max(0, Math.min(index, matches.length - 1));
    const optionElements = options.querySelectorAll("[role='option']");

    optionElements.forEach((option, optionIndex) => {
      const isActive = optionIndex === activeIndex;
      option.setAttribute("aria-selected", String(isActive));

      if (isActive) {
        input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function renderOptions(query = "") {
    const normalizedQuery = normalizeCountrySearch(query);
    matches = normalizedQuery
      ? sortedCountries.filter(([, name]) =>
          normalizeCountrySearch(name).includes(normalizedQuery),
        ).slice(0, 8)
      : featuredCountries;
    options.replaceChildren();
    activeIndex = -1;

    if (matches.length === 0) {
      options.hidden = true;
      emptyMessage.hidden = false;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      return;
    }

    emptyMessage.hidden = true;

    for (const country of matches) {
      const option = document.createElement("button");
      option.className = "country-picker__option";
      option.type = "button";
      option.id = `${options.id}-${country[0]}`;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");

      const flag = document.createElement("img");
      flag.className = "country-picker__flag";
      flag.src = `https://flagcdn.com/w40/${country[0].toLowerCase()}.png`;
      flag.alt = "";
      flag.width = 40;
      flag.height = 27;
      flag.loading = "lazy";
      flag.decoding = "async";
      flag.addEventListener(
        "error",
        () => {
          const fallback = document.createElement("span");
          fallback.className = "country-picker__flag-fallback";
          fallback.setAttribute("aria-hidden", "true");
          fallback.textContent = "🌐";
          flag.replaceWith(fallback);
        },
        { once: true },
      );

      const name = document.createElement("span");
      name.textContent = country[1];
      option.append(flag, name);
      option.addEventListener("pointerdown", (event) => event.preventDefault());
      option.addEventListener("click", () => selectCountry(country));
      options.append(option);
    }

    options.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  input.addEventListener("focus", () => renderOptions(input.value));
  input.addEventListener("input", () => {
    codeInput.value = "";
    input.setCustomValidity("Choose a country from the suggestions.");
    renderOptions(input.value);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (options.hidden) {
        renderOptions(input.value);
      }
      setActiveOption(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (options.hidden) {
        renderOptions(input.value);
      }
      setActiveOption(activeIndex < 0 ? matches.length - 1 : activeIndex - 1);
    } else if (event.key === "Enter" && !options.hidden && activeIndex >= 0) {
      event.preventDefault();
      selectCountry(matches[activeIndex]);
    } else if (event.key === "Escape") {
      closeOptions();
    }
  });
  input.addEventListener("blur", () => {
    window.setTimeout(closeOptions, 100);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!picker.contains(event.target)) {
      closeOptions();
    }
  });
}

function normalizeCountrySearch(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .trim();
}

function buildQuoteWhatsAppUrl(request, trackingCode) {
  const message = [
    "Hello ORENTA, I would like to request a shipment quote.",
    "",
    `Name: ${request.name}`,
    `Phone: ${request.phone}`,
    `Service: ${request.service}`,
    `Origin: ${request.origin}, ${request.originCountryName}`,
    `Destination: ${request.destination}, ${request.destinationCountryName}`,
    `Cargo details: ${request.cargo}`,
  ];

  if (trackingCode) {
    message.splice(1, 0, `Tracking reference: ${trackingCode}`);
  }

  if (request.timing) {
    message.push(`Timing: ${request.timing}`);
  }

  return `https://wa.me/250787051227?text=${encodeURIComponent(message.join("\n"))}`;
}

function initializeCoverageExplorer() {
  const routeCard = document.querySelector("[data-route-card]");

  if (!routeCard) {
    return;
  }

  const modeButtons = Array.from(routeCard.querySelectorAll("[data-coverage-mode]"));
  const panels = Array.from(routeCard.querySelectorAll("[data-coverage-panel]"));
  const routeSummary = routeCard.querySelector("[data-route-summary]");
  const routeMotion = routeCard.querySelector("[data-route-motion]");
  const originName = routeCard.querySelector('[data-route-name="origin"]');
  const destinationName = routeCard.querySelector('[data-route-name="destination"]');
  const originFlag = routeCard.querySelector('[data-route-flag="origin"]');
  const destinationFlag = routeCard.querySelector('[data-route-flag="destination"]');
  const originGlobe = routeCard.querySelector('[data-route-globe="origin"]');
  const destinationGlobe = routeCard.querySelector('[data-route-globe="destination"]');
  const airRoute = {
    origin: routeCard.querySelector('[data-air-location="origin"]').value,
    destination: routeCard.querySelector('[data-air-location="destination"]').value,
  };
  const seaRoute = {
    origin: { name: "China", flag: "cn" },
    destination: { name: "Rwanda", flag: "rw" },
  };
  const flagByLocation = {
    china: "cn",
    india: "in",
    dubai: "ae",
    "united arab emirates": "ae",
    uae: "ae",
    rwanda: "rw",
    kigali: "rw",
    bukavu: "cd",
    goma: "cd",
    uganda: "ug",
    drc: "cd",
    "democratic republic of the congo": "cd",
  };
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  let activeMode = "sea";

  function updateEndpoint(nameElement, flagElement, globeElement, location, flag) {
    const name = location.trim();
    const displayedName = name || "Choose a location";
    const flagCode = flag || flagByLocation[name.toLowerCase()];

    nameElement.textContent = displayedName;
    flagElement.hidden = !flagCode;
    globeElement.hidden = Boolean(flagCode);

    if (flagCode) {
      flagElement.src = `Assets/flags/${flagCode}.svg`;
    }
  }

  function updateRoute() {
    const route = activeMode === "sea" ? seaRoute : airRoute;
    const origin = activeMode === "sea" ? route.origin : null;
    const destination = activeMode === "sea" ? route.destination : null;
    const originLocation = origin ? origin.name : route.origin;
    const destinationLocation = destination
      ? destination.name
      : route.destination;
    const originFlagCode = origin ? origin.flag : null;
    const destinationFlagCode = destination ? destination.flag : null;

    updateEndpoint(
      originName,
      originFlag,
      originGlobe,
      originLocation,
      originFlagCode,
    );
    updateEndpoint(
      destinationName,
      destinationFlag,
      destinationGlobe,
      destinationLocation,
      destinationFlagCode,
    );

    routeCard.dataset.mode = activeMode;
    routeSummary.textContent =
      `${activeMode === "sea" ? "Sea" : "Air"} freight · ` +
      `${originLocation.trim() || "Choose origin"} to ` +
      `${destinationLocation.trim() || "choose destination"}`;

    if (!prefersReducedMotion && routeMotion) {
      routeMotion.setAttribute("dur", activeMode === "sea" ? "4.5s" : "2.4s");
      routeMotion.endElement();
      routeMotion.beginElement();
    }
  }

  for (const button of modeButtons) {
    button.addEventListener("click", () => {
      activeMode = button.dataset.coverageMode;

      for (const modeButton of modeButtons) {
        modeButton.setAttribute(
          "aria-pressed",
          String(modeButton === button),
        );
      }

      for (const panel of panels) {
        panel.hidden = panel.dataset.coveragePanel !== activeMode;
      }

      updateRoute();
    });
  }

  for (const button of routeCard.querySelectorAll("[data-route-choice]")) {
    button.addEventListener("click", () => {
      const locationType = button.dataset.routeChoice;
      const routeOptions = routeCard.querySelectorAll(
        `[data-route-choice="${locationType}"]`,
      );

      seaRoute[locationType] = {
        name: button.dataset.location,
        flag: button.dataset.flag,
      };

      for (const option of routeOptions) {
        option.setAttribute("aria-pressed", String(option === button));
      }

      if (activeMode === "sea") {
        updateRoute();
      }
    });
  }

  for (const input of routeCard.querySelectorAll("[data-air-location]")) {
    input.addEventListener("input", () => {
      airRoute[input.dataset.airLocation] = input.value;

      if (activeMode === "air") {
        updateRoute();
      }
    });
  }

  updateRoute();
}

function initializePartnerCardAnimations() {
  const cards = document.querySelectorAll("[data-partner-card]");

  if (cards.length === 0) {
    return;
  }

  if (!("IntersectionObserver" in window)) {
    for (const card of cards) {
      card.classList.add("is-visible");
    }

    return;
  }

  const observer = new IntersectionObserver(
    (entries, currentObserver) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          continue;
        }

        entry.target.classList.add("is-visible");
        currentObserver.unobserve(entry.target);
      }
    },
    { threshold: 0.15 },
  );

  for (const card of cards) {
    observer.observe(card);
  }
}
