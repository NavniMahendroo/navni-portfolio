/**
 * Decoupled 3D World Bridge
 *
 * Contract between the DOM portfolio and the isolated Three.js subsystem (`src/world/`).
 * Dynamically loads `WorldEngine.js` only when WebGL is supported and retains the
 * static botanical SVG fallback cleanly if WebGL or Three.js fails to initialize.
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

  const fallbackEl = stage.querySelector("[data-world-fallback], .hero__stage-fallback");
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const setFallbackHidden = (hidden) => {
    stage.classList.toggle("is-world-ready", hidden);
    if (!fallbackEl) return;

    if (hidden) {
      fallbackEl.setAttribute("aria-hidden", "true");
      if ("inert" in fallbackEl) {
        fallbackEl.inert = true;
      }
    } else {
      fallbackEl.removeAttribute("aria-hidden");
      if ("inert" in fallbackEl) {
        fallbackEl.inert = false;
      }
    }
  };

  const state = {
    webglSupported: hasWebGLSupport(),
    reducedMotion: reducedMotionQuery.matches,
    engine: null,
    destroy() {
      this.engine?.dispose?.();
      this.engine = null;
      setFallbackHidden(false);
    },
  };

  reducedMotionQuery.addEventListener("change", (event) => {
    state.reducedMotion = event.matches;
    state.engine?.setReducedMotion?.(state.reducedMotion);
  });

  if (!state.webglSupported) {
    return state;
  }

  try {
    const { WorldEngine } = await import("../world/WorldEngine.js");

    state.engine = new WorldEngine({
      container: stage,
      reducedMotion: state.reducedMotion,
      onReady: () => {
        setFallbackHidden(true);
      },
      onError: () => {
        setFallbackHidden(false);
      },
    });
  } catch {
    // Graceful fallback: keep static botanical SVG visible with zero layout shift
    setFallbackHidden(false);
    state.engine = null;
  }

  return state;
}
