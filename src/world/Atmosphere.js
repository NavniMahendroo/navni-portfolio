import * as THREE from "three";

/**
 * Creates a soft circular radial gradient texture on an offscreen canvas
 * so pollen and delicate glowing motes look atmospheric rather than hard pixels.
 */
function createSporeTexture({ warmCore = false } = {}) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );

  if (warmCore) {
    grad.addColorStop(0, "rgba(255, 250, 236, 1)");
    grad.addColorStop(0.28, "rgba(241, 230, 206, 0.72)");
    grad.addColorStop(0.65, "rgba(217, 185, 111, 0.18)");
    grad.addColorStop(1, "rgba(217, 185, 111, 0)");
  } else {
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.45, "rgba(255, 255, 255, 0.5)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function seededRandom(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function createPollenLayer({
  count,
  size,
  opacity,
  seedOffset,
  map,
  paletteHex = [0xf1e6ce, 0xe6daca, 0xd99a9b, 0xa5a486],
  minY = -0.45,
  heightSpan = 1.5,
  minRadius = 0.55,
  radiusSpan = 0.92,
}) {
  const positions = new Float32Array(count * 3);
  const basePositions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  const palette = paletteHex.map((hex) => new THREE.Color(hex));

  for (let i = 0; i < count; i++) {
    const s = i + seedOffset;
    const angle = seededRandom(s * 3 + 1) * Math.PI * 2;
    const radius = minRadius + seededRandom(s * 3 + 2) * radiusSpan;
    const y = minY + seededRandom(s * 3 + 3) * heightSpan;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.78;

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const c = palette[i % palette.length];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    phases[i] = seededRandom(s + 41) * Math.PI * 2;
    speeds[i] = 0.018 + seededRandom(s + 67) * 0.016;
  }

  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(positions, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positionAttr);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size,
    map,
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);

  function update(elapsed) {
    const arr = positionAttr.array;
    for (let i = 0; i < count; i++) {
      const p = phases[i];
      const idx = i * 3;
      const driftY = ((basePositions[idx + 1] - minY + elapsed * speeds[i]) % heightSpan) + minY;

      arr[idx] =
        basePositions[idx] +
        Math.sin(elapsed * 0.28 + p) * 0.045 +
        Math.cos(elapsed * 0.19 + p * 1.3) * 0.02;
      arr[idx + 1] = driftY + Math.sin(elapsed * 0.42 + p) * 0.022;
      arr[idx + 2] =
        basePositions[idx + 2] +
        Math.cos(elapsed * 0.24 + p) * 0.038 +
        Math.sin(elapsed * 0.31 + p * 0.7) * 0.018;
    }
    positionAttr.needsUpdate = true;
  }

  function reset() {
    positionAttr.array.set(basePositions);
    positionAttr.needsUpdate = true;
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return { points, update, reset, dispose };
}

/**
 * Restrained sanctuary atmosphere:
 * - Fine drifting botanical pollen specks
 * - Soft cream & rose dust particles
 * - Occasional delicate warm glowing motes near the canopy and clearing
 */
export function createAtmosphere({ count = 26 } = {}) {
  const group = new THREE.Group();
  group.name = "BotanicalSpores";

  const sporeMap = createSporeTexture({ warmCore: false });
  const glowMap = createSporeTexture({ warmCore: true });

  const glowCount = Math.max(3, Math.round(count * 0.22));
  const remaining = Math.max(2, count - glowCount);
  const fineCount = Math.max(1, Math.round(remaining * 0.65));
  const softCount = Math.max(1, remaining - fineCount);

  const fineLayer = createPollenLayer({
    count: fineCount,
    size: 0.03,
    opacity: 0.38,
    seedOffset: 0,
    map: sporeMap,
  });

  const softLayer = createPollenLayer({
    count: softCount,
    size: 0.052,
    opacity: 0.46,
    seedOffset: 100,
    map: sporeMap,
  });

  const glowLayer = createPollenLayer({
    count: glowCount,
    size: 0.068,
    opacity: 0.48,
    seedOffset: 240,
    map: glowMap,
    paletteHex: [0xf1e6ce, 0xe8d4a2],
    minY: 0.08,
    heightSpan: 0.88,
    minRadius: 0.24,
    radiusSpan: 0.56,
  });

  group.add(fineLayer.points, softLayer.points, glowLayer.points);

  return {
    object: group,
    update(elapsed) {
      fineLayer.update(elapsed);
      softLayer.update(elapsed);
      glowLayer.update(elapsed);
      glowLayer.points.material.opacity = 0.36 + 0.14 * Math.sin(elapsed * 0.85);
    },
    reset() {
      fineLayer.reset();
      softLayer.reset();
      glowLayer.reset();
      glowLayer.points.material.opacity = 0.48;
    },
    dispose() {
      fineLayer.dispose();
      softLayer.dispose();
      glowLayer.dispose();
      sporeMap.dispose();
      glowMap.dispose();
    },
  };
}
