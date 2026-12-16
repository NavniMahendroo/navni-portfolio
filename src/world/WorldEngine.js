import * as THREE from "three";
import { createLightingRig } from "./LightingRig.js";
import { createMossIsland } from "./MossIsland.js";
import { createAtmosphere } from "./Atmosphere.js";

/**
 * Isolated Three.js engine managing the Floating Moss Island scene inside `[data-world-stage]`.
 * Owns renderer lifecycle, responsive camera framing, visibility pausing, reduced-motion
 * handling, and clean GPU resource disposal.
 */
export class WorldEngine {
  constructor({ container, reducedMotion = false, onReady, onError } = {}) {
    if (!container) {
      throw new Error("WorldEngine requires a mount container element.");
    }

    this.container = container;
    this.reducedMotion = reducedMotion;
    this.onReady = onReady;
    this.onError = onError;

    this.isDisposed = false;
    this.isInViewport = true;
    this.isTabVisible = document.visibilityState !== "hidden";
    this.rafId = null;
    this.elapsed = 0;
    this.lastTimestamp = 0;

    const cores = navigator.hardwareConcurrency || 8;
    const isNarrowViewport = window.matchMedia("(max-width: 48rem)").matches;
    this.isLowPowerTier = isNarrowViewport || cores <= 4;

    this.#initScene();
    this.#bindObservers();
    this.#renderFirstFrame();
  }

  #initScene() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const maxDpr = this.isLowPowerTier ? 1.5 : 2;

    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("data-world-canvas", "");
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.tabIndex = -1;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;

    const enableShadows = !this.isLowPowerTier;
    this.renderer.shadowMap.enabled = enableShadows;
    if (enableShadows) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.scene = new THREE.Scene();
    // Subtle cream aerial perspective gently softening only the farthest rear edge
    this.scene.fog = new THREE.Fog(0xf2ebdd, 5.5, 9.6);
    this.#initSoftEnvironment();

    this.camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 25);
    this.#updateCameraFraming(width, height);

    this.lighting = createLightingRig({ enableShadows });
    this.island = createMossIsland();
    this.atmosphere = createAtmosphere({
      count: this.isLowPowerTier ? 14 : 26,
    });

    // Preserve generous negative space for the signature tree, meadow, and roots
    this.island.object.position.y = -0.1;
    this.avatarAnchor = this.island.avatarAnchor;

    this.scene.add(this.lighting.group);
    this.scene.add(this.island.object);
    this.scene.add(this.atmosphere.object);

    this.container.appendChild(this.canvas);
  }

  #updateCameraFraming(width, height) {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;

    // Pull back slightly on very narrow viewports so the island keeps generous side margins
    const baseDistance = 6.35;
    const distance = aspect < 0.78 ? baseDistance / Math.max(0.62, aspect / 0.78) : baseDistance;

    this.camera.position.set(0, 1.38, distance);
    this.camera.lookAt(0, -0.05, 0);
    this.camera.updateProjectionMatrix();
  }

  #bindObservers() {
    this.resizeObserver = new ResizeObserver((entries) => {
      if (this.isDisposed) return;
      for (const entry of entries) {
        const w = Math.max(1, Math.round(entry.contentRect.width));
        const h = Math.max(1, Math.round(entry.contentRect.height));
        const maxDpr = this.isLowPowerTier ? 1.5 : 2;

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        this.renderer.setSize(w, h, false);
        this.#updateCameraFraming(w, h);
        this.renderFrame();
      }
    });
    this.resizeObserver.observe(this.container);

    if ("IntersectionObserver" in window) {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.isInViewport = Boolean(entry?.isIntersecting);
          this.#syncLoopState();
        },
        { threshold: 0.02 }
      );
      this.intersectionObserver.observe(this.container);
    }

    this.onVisibilityChange = () => {
      this.isTabVisible = document.visibilityState !== "hidden";
      this.#syncLoopState();
    };
    document.addEventListener("visibilitychange", this.onVisibilityChange);

    this.onContextLost = (event) => {
      event.preventDefault();
      this.#stopLoop();
      this.onError?.(new Error("WebGL context lost"));
    };
    this.onContextRestored = () => {
      this.renderFrame();
      this.#syncLoopState();
    };

    this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored);
  }

  #renderFirstFrame() {
    if (this.reducedMotion) {
      this.island.resetPose();
      this.atmosphere.reset();
    }
    this.renderFrame();

    requestAnimationFrame(() => {
      if (!this.isDisposed) {
        this.onReady?.();
        this.#syncLoopState();
      }
    });
  }

  #shouldAnimate() {
    return (
      !this.isDisposed &&
      !this.reducedMotion &&
      this.isInViewport &&
      this.isTabVisible
    );
  }

  #syncLoopState() {
    if (this.#shouldAnimate()) {
      this.#startLoop();
    } else {
      this.#stopLoop();
    }
  }

  #startLoop() {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    // Cap active render cadence around ~50 FPS so 120Hz+ displays avoid wasted shadow renders
    const minFrameIntervalMs = 19.5;

    const tick = (now) => {
      if (!this.#shouldAnimate()) {
        this.rafId = null;
        return;
      }

      const elapsedMs = now - this.lastTimestamp;
      if (elapsedMs >= minFrameIntervalMs) {
        // Clamp delta so resuming after a pause never causes a sudden jump
        const delta = Math.min(0.05, Math.max(0, elapsedMs / 1000));
        this.lastTimestamp = now;
        this.elapsed += delta;

        this.island.update(this.elapsed);
        this.atmosphere.update(this.elapsed);
        this.renderFrame();
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  #stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  renderFrame() {
    if (this.isDisposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    if (this.reducedMotion) {
      this.#stopLoop();
      this.island.resetPose();
      this.atmosphere.reset();
      this.renderFrame();
    } else {
      this.#syncLoopState();
    }
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.#stopLoop();

    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);

    this.lighting.dispose();
    this.island.dispose();
    this.atmosphere.dispose();
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  #initSoftEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();

    const skyDomeGeo = new THREE.SphereGeometry(4, 16, 12);
    const skyDomeMat = new THREE.MeshBasicMaterial({
      color: 0xf6efdf,
      side: THREE.BackSide,
    });
    const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);

    const earthBounceGeo = new THREE.PlaneGeometry(6, 6);
    earthBounceGeo.rotateX(-Math.PI * 0.5);
    const earthBounceMat = new THREE.MeshBasicMaterial({ color: 0x737a50 });
    const earthBounce = new THREE.Mesh(earthBounceGeo, earthBounceMat);
    earthBounce.position.y = -1.5;

    const blossomSoftboxGeo = new THREE.PlaneGeometry(3, 2);
    const blossomSoftboxMat = new THREE.MeshBasicMaterial({ color: 0xf1dfd9 });
    const blossomSoftbox = new THREE.Mesh(blossomSoftboxGeo, blossomSoftboxMat);
    blossomSoftbox.position.set(-1.8, 1.4, -1.2);
    blossomSoftbox.lookAt(0, 0, 0);

    envScene.add(skyDome, earthBounce, blossomSoftbox);

    this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.3;

    skyDomeGeo.dispose();
    skyDomeMat.dispose();
    earthBounceGeo.dispose();
    earthBounceMat.dispose();
    blossomSoftboxGeo.dispose();
    blossomSoftboxMat.dispose();
    pmrem.dispose();
  }
}
