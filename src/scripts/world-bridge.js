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

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const state = {
    webglSupported: hasWebGLSupport(),
    reducedMotion: reducedMotionQuery.matches,
    engine: null,
    destroy() {
      this.engine?.dispose?.();
      this.engine = null;
      stage.classList.remove("is-world-ready");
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
        stage.classList.add("is-world-ready");
      },
      onError: () => {
        stage.classList.remove("is-world-ready");
      },
    });
  } catch {
    // Graceful fallback: keep static botanical SVG visible with zero layout shift
    stage.classList.remove("is-world-ready");
    state.engine = null;
  }

  return state;
}
