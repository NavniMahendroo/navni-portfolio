/**
 * Decoupled 3D World Bridge
 *
 * Contract between the DOM portfolio and the future Three.js subsystem (`src/world/`).
 * Milestone 1 keeps this as a lightweight capability guard & lifecycle boundary so
 * Milestones 2 & 3 can mount the Moss Island & Chibi Avatar without modifying
 * HTML structure, CSS layout, or core page scripts.
 */

export function hasWebGLSupport() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (probe.getContext("webgl2") || probe.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

export async function initWorldBridge() {
  const stage = document.querySelector("[data-world-stage]");
  if (!stage) {
    return null;
  }

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const state = {
    webglSupported: hasWebGLSupport(),
    reducedMotion: reducedMotionQuery.matches,
    engine: null,
  };

  // Keep DOM listeners ready for Milestone 2+ without coupling Three.js to the core UI
  reducedMotionQuery.addEventListener("change", (event) => {
    state.reducedMotion = event.matches;
    state.engine?.setReducedMotion?.(state.reducedMotion);
  });

  if (!state.webglSupported) {
    return state;
  }

  /*
   * Milestone 2 Integration Hook:
   * Dynamically import `../world/WorldEngine.js` here once built, mount its
   * `<canvas data-world-canvas aria-hidden="true">` inside `stage`, and add
   * `stage.classList.add("is-world-ready")` on first rendered frame.
   */

  return state;
}
