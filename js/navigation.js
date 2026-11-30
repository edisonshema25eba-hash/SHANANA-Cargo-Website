export function initializeNavigation() {
  const header = document.querySelector(".site-header");
  const menuToggle = document.querySelector("[data-menu-toggle]");
  const navigation = document.querySelector("#primary-navigation");

  if (!header || !menuToggle || !navigation) {
    throw new Error(
      "The site header, navigation menu, or its toggle button was not loaded.",
    );
  }

  function closeMenu() {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");
    navigation.classList.remove("is-open");
  }

  menuToggle.addEventListener("click", () => {
    const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";

    menuToggle.setAttribute("aria-expanded", String(!isExpanded));
    menuToggle.setAttribute(
      "aria-label",
      isExpanded ? "Open navigation menu" : "Close navigation menu",
    );
    navigation.classList.toggle("is-open", !isExpanded);
  });

  navigation.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMenu();
    }
  });

  initializeSectionAwareBackground(header);
}

function initializeSectionAwareBackground(header) {
  const sections = Array.from(document.querySelectorAll("[data-header-theme]"));

  if (sections.length === 0) {
    return;
  }

  function updateTheme() {
    const headerBottom = header.getBoundingClientRect().bottom;
    const sampleY = Math.min(window.innerHeight - 1, headerBottom + 120);
    const currentSection = sections.find((section) => {
      const bounds = section.getBoundingClientRect();

      return bounds.top <= sampleY && bounds.bottom > sampleY;
    });

    header.dataset.sectionTheme = currentSection
      ? currentSection.dataset.headerTheme
      : "light";
  }

  window.addEventListener("scroll", updateTheme, { passive: true });
  window.addEventListener("resize", updateTheme);
  document.addEventListener("visibilitychange", updateTheme);
  updateTheme();
}
