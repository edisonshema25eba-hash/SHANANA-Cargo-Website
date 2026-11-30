import { initializeNavigation } from "./navigation.js";

export function initializeHomepage() {
  initializeNavigation();
  initializeHeroSlideshow();
  initializeQuoteRequest();
  initializeCoverageExplorer();
  initializePartnerCardAnimations();

  const year = document.querySelector("[data-current-year]");

  if (!year) {
    throw new Error("The footer year placeholder was not loaded.");
  }

  year.textContent = String(new Date().getFullYear());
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

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const message = [
      "Hello ORENTA, I would like to request a shipment quote.",
      "",
      `Name: ${formData.get("name")}`,
      `Phone: ${formData.get("customerPhone")}`,
      `Service: ${formData.get("service")}`,
      `Origin: ${formData.get("origin")}`,
      `Destination: ${formData.get("destination")}`,
      `Cargo details: ${formData.get("cargo")}`,
    ];
    const timing = formData.get("timing");

    if (timing) {
      message.push(`Timing: ${timing}`);
    }

    window.location.assign(
      `https://wa.me/250787051227?text=${encodeURIComponent(message.join("\n"))}`,
    );
  });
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
