/**
 * Application Bootstrap — NAVNI: A Little Digital Universe
 */

import { initNavigation } from "./navigation.js";
import { initMotion } from "./motion.js";
import { initWorldBridge } from "./world-bridge.js";

// Enable reveal transitions only when ES modules execute cleanly
document.documentElement.classList.add("js-ready");

function updateFooterYear() {
  const yearEl = document.querySelector("[data-current-year]");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
}

function scheduleDeferredWorldMount() {
  const mount = () => {
    initWorldBridge();
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(mount, { timeout: 1500 });
  } else {
    window.setTimeout(mount, 250);
  }
}

function bootstrap() {
  updateFooterYear();
  initNavigation();
  initMotion();
  scheduleDeferredWorldMount();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
} else {
  bootstrap();
}
