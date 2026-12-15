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
  const driftScales = new Float32Array(count);

  const palette = paletteHex.map((hex) => new THREE.Color(hex));

  for (let i = 0; i < count; i++) {
    const s = i + seedOffset;
    const angle = seededRandom(s * 3 + 1) * Math.PI * 2;
    const radius = minRadius + Math.sqrt(seededRandom(s * 3 + 2)) * radiusSpan;
    const y = minY + seededRandom(s * 3 + 3) * heightSpan;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.78;

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const c = palette[Math.floor(seededRandom(s + 101) * palette.length)];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    phases[i] = seededRandom(s + 41) * Math.PI * 2;
    speeds[i] = 0.04 + seededRandom(s + 67) * 0.026;
    driftScales[i] = 0.58 + seededRandom(s + 97) * 0.84;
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
      const drift = driftScales[i];
      const driftY = ((basePositions[idx + 1] - minY + elapsed * speeds[i]) % heightSpan) + minY;

      arr[idx] =
        basePositions[idx] +
        Math.sin(elapsed * 0.34 + p) * 0.1 * drift +
        Math.cos(elapsed * 0.25 + p * 1.3) * 0.045 * drift;
      arr[idx + 1] = driftY + Math.sin(elapsed * 0.48 + p) * 0.05 * drift;
      arr[idx + 2] =
        basePositions[idx + 2] +
        Math.cos(elapsed * 0.31 + p) * 0.09 * drift +
        Math.sin(elapsed * 0.4 + p * 0.7) * 0.042 * drift;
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

function createDriftingPetals(count) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.012, 0.006, -0.02, 0.03, -0.008, 0.043);
  shape.bezierCurveTo(-0.004, 0.048, 0, 0.043, 0, 0.039);
  shape.bezierCurveTo(0.004, 0.048, 0.009, 0.045, 0.014, 0.038);
  shape.bezierCurveTo(0.022, 0.022, 0.015, 0.006, 0, 0);

  const geometry = new THREE.ShapeGeometry(shape, 8);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffe6e5,
    roughness: 0.64,
    metalness: 0,
    clearcoat: 0.14,
    sheen: 0.28,
    sheenColor: new THREE.Color(0xf4bfc9),
    emissive: 0x240d14,
    emissiveIntensity: 0.12,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = "DriftingBlossomPetals";
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const base = Array.from({ length: count }, (_, i) => {
    const seed = i + 371;
    return {
      x: -0.72 + seededRandom(seed * 3 + 1) * 0.48,
      y: 0.82 + seededRandom(seed * 3 + 2) * 0.48,
      z: 0.16 + (seededRandom(seed * 3 + 3) - 0.5) * 0.62,
      phase: seededRandom(seed + 11),
      speed: 0.06 + seededRandom(seed + 19) * 0.03,
      scale: 1.25 + seededRandom(seed + 29) * 0.8,
      color: [0xffe5e6, 0xf3cbd2, 0xfff2e8][Math.floor(seededRandom(seed + 37) * 3)],
    };
  });
  const color = new THREE.Color();
  base.forEach((petal, i) => {
    color.setHex(petal.color);
    mesh.setColorAt(i, color);
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  function update(elapsed) {
    base.forEach((petal, i) => {
      const fall = (petal.phase + elapsed * petal.speed) % 1;
      dummy.position.set(
        petal.x + fall * 1.08 + Math.sin(elapsed * 0.48 + petal.phase * 6.28) * 0.2,
        petal.y - fall * 0.94 + Math.sin(elapsed * 0.62 + petal.phase * 7) * 0.055,
        petal.z + Math.cos(elapsed * 0.38 + petal.phase * 6.28) * 0.16 + fall * 0.24
      );
      dummy.rotation.set(
        0.3 + Math.sin(elapsed * 0.78 + petal.phase * 5) * 0.34,
        petal.phase * Math.PI * 2 + elapsed * 0.2,
        Math.sin(elapsed * 0.72 + petal.phase * 7) * 0.9
      );
      dummy.scale.setScalar(petal.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return {
    mesh,
    update,
    reset() {
      update(0);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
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
    size: 0.038,
    opacity: 0.44,
    seedOffset: 0,
    map: sporeMap,
  });

  const softLayer = createPollenLayer({
    count: softCount,
    size: 0.062,
    opacity: 0.52,
    seedOffset: 100,
    map: sporeMap,
  });

  const glowLayer = createPollenLayer({
    count: glowCount,
    size: 0.078,
    opacity: 0.52,
    seedOffset: 240,
    map: glowMap,
    paletteHex: [0xf1e6ce, 0xe8d4a2, 0xd8aca4],
    minY: 0.08,
    heightSpan: 0.88,
    minRadius: 0.24,
    radiusSpan: 0.56,
  });
  const petals = createDriftingPetals(count < 20 ? 8 : 14);

  group.add(fineLayer.points, softLayer.points, glowLayer.points, petals.mesh);

  return {
    object: group,
    update(elapsed) {
      fineLayer.update(elapsed);
      softLayer.update(elapsed);
      glowLayer.update(elapsed);
      petals.update(elapsed);
      glowLayer.points.material.opacity = 0.34 + 0.12 * Math.sin(elapsed * 0.42);
    },
    reset() {
      fineLayer.reset();
      softLayer.reset();
      glowLayer.reset();
      petals.reset();
      glowLayer.points.material.opacity = 0.34;
    },
    dispose() {
      fineLayer.dispose();
      softLayer.dispose();
      glowLayer.dispose();
      petals.dispose();
      sporeMap.dispose();
      glowMap.dispose();
    },
  };
}
