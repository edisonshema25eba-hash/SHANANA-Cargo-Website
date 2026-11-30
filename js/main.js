import { initializeNavigation } from "./navigation.js";

export function initializeHomepage() {
  initializeNavigation();
  initializeCoverageExplorer();

  const year = document.querySelector("[data-current-year]");

  if (!year) {
    throw new Error("The footer year placeholder was not loaded.");
  }

  year.textContent = String(new Date().getFullYear());
}

function initializeCoverageExplorer() {
  const modeButtons = Array.from(
    document.querySelectorAll("[data-coverage-mode]"),
  );
  const panels = Array.from(
    document.querySelectorAll("[data-coverage-panel]"),
  );

  for (const button of modeButtons) {
    button.addEventListener("click", () => {
      const selectedMode = button.dataset.coverageMode;

      for (const modeButton of modeButtons) {
        modeButton.setAttribute(
          "aria-pressed",
          String(modeButton === button),
        );
      }

      for (const panel of panels) {
        panel.hidden = panel.dataset.coveragePanel !== selectedMode;
      }
    });
  }
}
