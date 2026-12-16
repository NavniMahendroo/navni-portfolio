import * as THREE from "three";

const BASE_RADIUS = 0.92;

function seededRandom(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function hash3(ix, iy, iz) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise3D(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return (nxy0 + (nxy1 - nxy0) * uz) * 2.0 - 1.0;
}

function fbm3D(x, y, z, octaves = 3) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise3D(x * freq, y * freq, z * freq);
    freq *= 2.06;
    amp *= 0.48;
  }
  return sum;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Merges simple geometries into a single indexed BufferGeometry and disposes intermediates.
 */
function mergeGeometriesSimple(geos) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  let vertexOffset = 0;

  for (const g of geos) {
    g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const col = g.attributes.color;
    const idx = g.index;

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(
        norm ? norm.getX(i) : 0,
        norm ? norm.getY(i) : 1,
        norm ? norm.getZ(i) : 0
      );
      colors.push(
        col ? col.getX(i) : 1,
        col ? col.getY(i) : 1,
        col ? col.getZ(i) : 1
      );
    }

    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices.push(vertexOffset + idx.getX(i));
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices.push(vertexOffset + i);
      }
    }
    vertexOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  merged.setIndex(indices);
  return merged;
}

/**
 * Tileable procedural micro-bump texture for velvety moss or mineral rock grain (256x256 seamless torus noise).
 */
function createOrganicBumpTexture({ seed = 11, fineScale = 0.55, repeat = [3, 3] } = {}) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const n = fbm3D(
        Math.cos(u) * 2.4 + Math.cos(v) * 0.9 + seed,
        Math.sin(u) * 2.4 + Math.sin(v) * 0.9,
        Math.cos(v) * 2.4 - Math.sin(u) * 0.9,
        3
      );
      const grain = (seededRandom(x * 131 + y * 977 + seed * 53) - 0.5) * fineScale;
      const val = Math.max(0, Math.min(255, Math.round((0.5 + n * 0.34 + grain) * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  return texture;
}

/**
 * Painterly velvety moss mottling map (256x256 seamless) multiplied into vertex colors.
 */
function createMossAlbedoTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const mottle = fbm3D(
        Math.cos(u) * 2.1 + 4.3,
        Math.sin(u) * 2.1 + Math.cos(v) * 2.1,
        Math.sin(v) * 2.1 - 1.7,
        3
      );
      const fine = (seededRandom(x * 89 + y * 613) - 0.5) * 0.16;
      const fibers = Math.sin(u * 23 + Math.sin(v * 7) * 1.8) * 0.018;
      const lum = Math.max(0.68, Math.min(1.0, 0.84 + mottle * 0.2 + fine + fibers));
      const warmTint = mottle > 0.08 ? 1.05 : 0.95;
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.round(lum * 236 * warmTint));
      data[idx + 1] = Math.min(255, Math.round(lum * 246));
      data[idx + 2] = Math.min(255, Math.round(lum * (mottle < -0.1 ? 204 : 220)));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  return texture;
}

/**
 * Natural sedimentary mineral grain texture (256x256) avoiding uniform horizontal banding.
 */
function createRockStrataTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const n = fbm3D(
        Math.cos(u) * 3.1 + Math.sin(v) * 0.75 + 2.2,
        Math.sin(v) * 3.2 + Math.sin(u) * 1.4,
        Math.sin(u) * 3.1 - Math.cos(v) * 0.7,
        3
      );
      const strata =
        0.5 +
        0.22 * Math.sin(v * 4.3 + n * 4.2 + Math.sin(u * 2.5 + n) * 0.65) +
        0.08 * Math.sin(v * 8.6 + n * 6.0 + u * 1.4);
      const grit = (seededRandom(x * 197 + y * 449) - 0.5) * 0.15;
      const shade = Math.max(0.76, Math.min(1.0, 0.88 + (strata - 0.5) * 0.24 + grit * 0.35));
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(shade * 255);
      data[idx + 1] = Math.round(shade * 246);
      data[idx + 2] = Math.round(shade * 234);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

/**
 * Vertical furrowed bark bump texture for the signature flowering tree.
 */
function createBarkBumpTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const furrow =
        Math.sin(u * 9 + Math.sin(v * 2) * 1.1) * 0.35 +
        Math.cos(u * 17 + v * 3) * 0.16;
      const grain = (seededRandom(x * 71 + y * 313) - 0.5) * 0.28;
      const val = Math.max(0, Math.min(255, Math.round((0.5 + furrow * 0.45 + grain) * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 3);
  return texture;
}

/**
 * Radial dark-olive contact-shadow texture for subtle terrain ambient occlusion.
 */
function createContactAoTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.04,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, "rgba(42, 46, 28, 0.46)");
  grad.addColorStop(0.55, "rgba(52, 56, 35, 0.2)");
  grad.addColorStop(1, "rgba(52, 56, 35, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Velvety micro-roughness map so sunlit moss tips catch soft highlights while hollows stay deeply matte.
 */
function createMossRoughnessTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const softPatch = 0.5 + 0.5 * Math.sin(u * 3 + 0.4) * Math.cos(v * 3 - 0.9);
      const micro = seededRandom(x * 151 + y * 487);
      const rough = Math.round((0.86 + softPatch * 0.08 + micro * 0.05) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = rough;
      data[idx + 1] = rough;
      data[idx + 2] = rough;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

/**
 * Patches instanced foliage materials so blade & frond tips bend gently in a travelling meadow breeze
 * while roots stay planted cleanly inside the moss.
 */
function applyBreezeSway(material, windUniforms, { minY = 0.014, maxY = 0.145, ampZ = 0.015 } = {}) {
  material.customProgramCacheKey = () => `breeze-sway-${minY}-${maxY}-${ampZ}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindAmp = windUniforms.uWindAmp;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uWindTime;
uniform float uWindAmp;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
float breezeMask = smoothstep(${minY.toFixed(4)}, ${maxY.toFixed(4)}, transformed.y);
#ifdef USE_INSTANCING
  vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#else
  vec3 instOrigin = vec3(0.0);
#endif
float breezePhase = uWindTime * 1.12 + instOrigin.x * 4.2 + instOrigin.z * 3.3;
float breezeWave = sin(breezePhase) * 0.72 + cos(breezePhase * 0.61 + 1.1) * 0.28;
transformed.z += breezeWave * breezeMask * uWindAmp * ${ampZ.toFixed(4)};
transformed.x += cos(breezePhase * 0.84) * breezeMask * uWindAmp * ${(ampZ * 0.55).toFixed(4)};`
      );
  };
}

/**
 * Asymmetrical multi-lobe island footprint radius at polar angle `angle`.
 */
function footprintRadius(angle) {
  const ellip =
    1.0 /
    Math.sqrt(
      Math.pow(Math.cos(angle) / 1.16, 2) + Math.pow(Math.sin(angle) / 0.86, 2)
    );
  const lobes =
    1.0 +
    0.14 * Math.sin(angle * 2.0 + 0.55) +
    0.095 * Math.cos(angle * 3.0 - 1.15) +
    0.055 * Math.sin(angle * 5.0 + 1.65) +
    0.025 * Math.cos(angle * 7.0 - 0.6) +
    0.016 * Math.sin(angle * 9.0 + 0.85);
  return BASE_RADIUS * ellip * lobes;
}

/**
 * Maps polar (angle, rFrac) onto the asymmetric island footprint so botanical clusters
 * naturally populate headlands while leaving the central clearing open.
 */
function polarMeadow(angle, rFrac) {
  const r = rFrac * footprintRadius(angle);
  return { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
}

/**
 * Compact pond query stub preserved for shared placement filters (no carved water basin).
 */
function samplePondBasin() {
  return 0;
}

/**
 * Rolling organic moss surface height at (x, z) with natural knolls, subtle micro-relief,
 * and a calm open central clearing (`sampleMossHeight(0, 0) === 0.17`) for Milestone 3's avatar.
 */
function sampleMossHeight(x, z) {
  const r = Math.sqrt(x * x + z * z);
  const angle = Math.atan2(z, x);
  const maxR = footprintRadius(angle);
  const rNorm = Math.min(1.25, r / maxR);

  const hillMask = smoothstep(0.28, 0.86, rNorm);

  // Back-left mossy knoll supporting the signature sakura tree
  const dKnollA = Math.hypot(x + 0.46, z + 0.18);
  const knollA = 0.125 * Math.exp(-(dKnollA * dKnollA) / 0.16);

  // Right gentle meadow flower bank
  const dKnollB = Math.hypot(x - 0.46, z + 0.04);
  const knollB = 0.072 * Math.exp(-(dKnollB * dKnollB) / 0.14);

  // Front-left subtle boulder rise
  const dKnollC = Math.hypot(x + 0.34, z - 0.34);
  const knollC = 0.048 * Math.exp(-(dKnollC * dKnollC) / 0.11);

  // Subtle dip & multi-frequency meadow micro-imperfections outside central clearing
  const dDip = Math.hypot(x + 0.08, z + 0.44);
  const subtleDip = -0.022 * Math.exp(-(dDip * dDip) / 0.05);

  const undulation =
    0.022 * Math.sin(x * 3.9 + 0.4) * Math.cos(z * 3.5 - 0.5) +
    0.014 * Math.cos((x - z) * 5.6) +
    0.009 * Math.sin(x * 10.6 + z * 8.2) * Math.cos(x * 9.1 - z * 10.4) +
    0.004 * Math.sin(x * 21.3 - z * 17.8);

  const dome = 0.15 * (1.0 - Math.pow(Math.min(rNorm, 1.0), 2.2));

  return 0.02 + dome + (knollA + knollB + knollC + subtleDip + undulation) * hillMask;
}

/**
 * Continuous undulating moss blanket with thick curled overhanging rim tongues,
 * moss-to-earth transitions, and baked AO shading under tree roots and boulders.
 */
function createMossCanopy(mossAlbedo, mossBump, mossRoughness, aoAnchors, disposables) {
  const geo = new THREE.SphereGeometry(1, 92, 40, 0, Math.PI * 2, 0, Math.PI * 0.64);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cShadow = new THREE.Color(0x272c17);
  const cDeepOlive = new THREE.Color(0x484e2e);
  const cOlive = new THREE.Color(0x757d4b);
  const cSage = new THREE.Color(0x9ea26f);
  const cSunMeadow = new THREE.Color(0xc5c086);
  const cExposedEarth = new THREE.Color(0x846f54);
  const cSoilEdge = new THREE.Color(0x887d65);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const angle = Math.atan2(vz, vx);
    const maxR = footprintRadius(angle);
    const radial = Math.sqrt(vx * vx + vz * vz);

    let x = vx * maxR;
    let z = vz * maxR;
    let y;

    if (vy >= 0) {
      y = sampleMossHeight(x, z);
    } else {
      const drapeTongues =
        Math.max(0, Math.sin(angle * 3.0 + 0.5)) * 0.19 +
        Math.max(0, Math.cos(angle * 5.0 - 1.15)) * 0.13 +
        Math.max(0, Math.sin(angle * 8.0 + 2.2)) * 0.065;
      // Slight rounded moss lip puff right at rim before tucking under cliff shelf
      const lipSwell = Math.exp(-Math.pow((vy + 0.08) / 0.09, 2)) * 0.04;
      const tuck = 1.0 + lipSwell + vy * 0.2;
      x *= tuck;
      z *= tuck;
      y = 0.022 + vy * (0.24 + drapeTongues);
    }

    pos.setXYZ(i, x, y, z);

    const patchNoise = 0.5 + 0.5 * Math.sin(x * 4.2 + z * 3.1) * Math.cos(x * 2.5 - z * 4.6);
    const microVar = 0.5 + 0.5 * Math.sin((x - z) * 8.2);
    const rimEarthNoise = 0.5 + 0.5 * Math.sin(angle * 4.0 + x * 6.5) * Math.cos(z * 5.8);

    const dTree = Math.hypot(x + 0.46, z + 0.18);
    const treeShade = Math.exp(-(dTree * dTree) / 0.08);

    let localAo = 0;
    for (let k = 0; k < aoAnchors.length; k++) {
      const a = aoAnchors[k];
      const dist = Math.hypot(x - a.x, z - a.z);
      localAo = Math.max(localAo, a.strength * Math.exp(-(dist * dist) / (a.radius * a.radius)));
    }

    if (vy < -0.01) {
      const overhangT = smoothstep(-0.38, 0.0, vy);
      tmpColor.copy(cShadow).lerp(cDeepOlive, overhangT * 0.78).lerp(cOlive, overhangT * 0.42);
      if (vy < -0.22) {
        tmpColor.lerp(cSoilEdge, smoothstep(-0.22, -0.4, vy) * 0.42);
      }
    } else {
      const heightHighlight = smoothstep(0.04, 0.24, y);
      tmpColor.copy(cDeepOlive).lerp(cOlive, 0.46 + heightHighlight * 0.54);
      tmpColor.lerp(cSage, heightHighlight * (patchNoise * 0.52 + microVar * 0.18));
      if (heightHighlight > 0.5) {
        tmpColor.lerp(cSunMeadow, (heightHighlight - 0.5) * 0.72);
      }
      if (radial < 0.42) {
        tmpColor.lerp(cSunMeadow, (1.0 - radial / 0.42) * 0.42);
      }
      const earthSeam =
        treeShade * 0.36 +
        smoothstep(0.76, 0.96, radial) * smoothstep(0.55, 0.92, rimEarthNoise) * 0.42;
      if (earthSeam > 0.08) {
        tmpColor.lerp(cExposedEarth, Math.min(0.42, earthSeam));
      }
      if (treeShade > 0.12) {
        tmpColor.lerp(cDeepOlive, treeShade * 0.42);
      }
      if (localAo > 0.05) {
        tmpColor.lerp(cShadow, localAo * 0.48);
      }
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: mossAlbedo,
    bumpMap: mossBump,
    bumpScale: 0.044,
    roughnessMap: mossRoughness,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.4,
  });

  disposables.push(geo, mat);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "MossCanopy";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Generates a smoothly tapered tube geometry with optional subtle organic fluting.
 */
function createTaperedTubeGeometry(
  curve,
  tubularSegments,
  radialSegments,
  rStart,
  rEnd,
  palette = [0x635b44, 0x544838, 0x41372b],
  fluteAmp = 0
) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const points = curve.getSpacedPoints(tubularSegments);

  const positions = [];
  const colors = [];
  const indices = [];

  const cTop = new THREE.Color(palette[0]);
  const cMid = new THREE.Color(palette[1]);
  const cTip = new THREE.Color(palette[2]);
  const tmp = new THREE.Color();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const baseRadius = rStart * Math.pow(1 - t, 0.84) + rEnd * t;
    const p = points[i];
    const N = frames.normals[i];
    const B = frames.binormals[i];

    if (t < 0.45) {
      tmp.copy(cTop).lerp(cMid, t / 0.45);
    } else {
      tmp.copy(cMid).lerp(cTip, (t - 0.45) / 0.55);
    }

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const flute =
        fluteAmp > 0
          ? 1.0 + fluteAmp * (1.0 - t * 0.65) * Math.sin(v * 5 + t * 4.5)
          : 1.0;
      const radius = baseRadius * flute;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      const vx = p.x + radius * (cos * N.x + sin * B.x);
      const vy = p.y + radius * (cos * N.y + sin * B.y);
      const vz = p.z + radius * (cos * N.z + sin * B.z);

      positions.push(vx, vy, vz);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted 5-petal sakura blossom cluster with subtle inner throat shade and golden stamen bud.
 */
function buildBlossomSprigGeometry() {
  const parts = [];
  const petalPalette = [0xffe6e2, 0xf6d8d8, 0xfff0e5, 0xebc5ce, 0xf5ded1];
  for (let p = 0; p < 5; p++) {
    const petal = buildRoundPetalGeometry({ tintTip: true });
    const petalColor = new THREE.Color(petalPalette[p]);
    const colors = petal.getAttribute("color");
    for (let i = 0; i < colors.count; i++) {
      colors.setXYZ(
        i,
        colors.getX(i) * petalColor.r,
        colors.getY(i) * petalColor.g,
        colors.getZ(i) * petalColor.b
      );
    }
    const irregular = 0.84 + (p % 2) * 0.14;
    petal.scale(irregular, irregular, irregular);
    petal.rotateX(0.32 + (p % 2) * 0.1);
    petal.rotateY((p * Math.PI * 2) / 5 + 0.18 * (p % 2));
    parts.push(petal);
  }
  const bud = new THREE.SphereGeometry(0.0068, 5, 4);
  bud.translate(0, 0.0046, 0);
  const budCols = new Float32Array(bud.attributes.position.count * 3);
  for (let c = 0; c < budCols.length; c += 3) {
    budCols[c] = 0.97;
    budCols[c + 1] = 0.85;
    budCols[c + 2] = 0.6;
  }
  bud.setAttribute("color", new THREE.BufferAttribute(budCols, 3));
  parts.push(bud);
  return mergeGeometriesSimple(parts);
}

/**
 * Signature miniature bonsai-sakura tree perched on the back-left knoll:
 * - Sculpted fluted S-curve trunk, flared mossy roots & spreading secondary/tertiary twigs
 * - Open, airy layered canopy of individually modeled, branch-facing sakura blossoms
 * - Soft sage inner foliage sprigs, swaying blossom garlands & airborne drifting petals
 */
function createSignatureTree(barkBump, _mossBump, disposables) {
  const group = new THREE.Group();
  group.name = "SignatureBlossomTree";

  const treeX = -0.46;
  const treeZ = -0.18;
  const baseY = sampleMossHeight(treeX, treeZ) - 0.025;
  group.position.set(treeX, baseY, treeZ);
  group.scale.setScalar(1.1);

  const barkMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: barkBump,
    bumpScale: 0.026,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  disposables.push(barkMat);

  // Expressive S-curved dark-bark trunk & finely forked open canopy twigs
  const branchSpecs = [
    // Main sinuous trunk leaning gently right over the mossy clearing edge
    {
      pts: [
        [0, 0, 0],
        [-0.028, 0.09, 0.014],
        [0.022, 0.21, 0.008],
        [0.068, 0.34, 0.022],
      ],
      rStart: 0.044,
      rEnd: 0.013,
      radSegs: 9,
      flute: 0.14,
      palette: [0x585e3c, 0x5c4d3e, 0x463a2f],
    },
    // Sweeping outer-left bough
    {
      pts: [
        [0.008, 0.195, 0.008],
        [-0.078, 0.275, -0.032],
        [-0.165, 0.345, -0.068],
        [-0.24, 0.372, -0.09],
      ],
      rStart: 0.02,
      rEnd: 0.0032,
      palette: [0x5a4c3d, 0x4e4236, 0x41362c],
    },
    // Left upper twig fork
    {
      pts: [
        [-0.092, 0.282, -0.038],
        [-0.125, 0.368, 0.022],
        [-0.16, 0.438, 0.064],
      ],
      rStart: 0.0095,
      rEnd: 0.0022,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    // Left-far tertiary twig
    {
      pts: [
        [-0.165, 0.345, -0.068],
        [-0.215, 0.395, -0.038],
        [-0.258, 0.422, -0.015],
      ],
      rStart: 0.0062,
      rEnd: 0.0016,
      palette: [0x524438, 0x483c31, 0x41362c],
    },
    // Forward-right arching primary bough framing the central clearing
    {
      pts: [
        [0.036, 0.25, 0.014],
        [0.122, 0.328, 0.062],
        [0.205, 0.39, 0.105],
        [0.268, 0.415, 0.13],
      ],
      rStart: 0.018,
      rEnd: 0.003,
      palette: [0x5a4c3d, 0x4e4236, 0x41362c],
    },
    // Sub-twig angling upward-right from forward bough
    {
      pts: [
        [0.126, 0.332, 0.065],
        [0.165, 0.412, 0.005],
        [0.202, 0.472, -0.036],
      ],
      rStart: 0.009,
      rEnd: 0.0022,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    // High sunlit right tertiary tip
    {
      pts: [
        [0.18, 0.375, 0.09],
        [0.232, 0.435, 0.062],
        [0.275, 0.468, 0.045],
      ],
      rStart: 0.0062,
      rEnd: 0.0016,
      palette: [0x524438, 0x483c31, 0x41362c],
    },
    // Upper crown curving spire limb
    {
      pts: [
        [0.06, 0.328, 0.02],
        [0.035, 0.422, -0.042],
        [-0.018, 0.506, -0.09],
      ],
      rStart: 0.014,
      rEnd: 0.0026,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    // Crown apex secondary fork
    {
      pts: [
        [0.035, 0.422, -0.042],
        [-0.04, 0.475, -0.01],
        [-0.095, 0.508, 0.018],
      ],
      rStart: 0.0068,
      rEnd: 0.0018,
      palette: [0x524438, 0x483c31, 0x41362c],
    },
    // Back crown reaching twig
    {
      pts: [
        [0.052, 0.332, 0.018],
        [0.112, 0.42, -0.034],
        [0.16, 0.482, -0.072],
      ],
      rStart: 0.011,
      rEnd: 0.0024,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    // Fine exposed front-facing sprig twig
    {
      pts: [
        [0.018, 0.23, 0.012],
        [-0.028, 0.295, 0.072],
        [-0.068, 0.342, 0.118],
      ],
      rStart: 0.0085,
      rEnd: 0.002,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    // Fine flowering tips branching from the main boughs
    {
      pts: [[-0.13, 0.35, -0.055], [-0.18, 0.405, -0.11], [-0.225, 0.44, -0.13]],
      rStart: 0.0048,
      rEnd: 0.0011,
      radSegs: 5,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    {
      pts: [[-0.21, 0.38, -0.075], [-0.27, 0.395, -0.12], [-0.3, 0.43, -0.16]],
      rStart: 0.0041,
      rEnd: 0.001,
      radSegs: 5,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    {
      pts: [[-0.13, 0.405, 0.045], [-0.12, 0.46, 0.095], [-0.155, 0.485, 0.125]],
      rStart: 0.0045,
      rEnd: 0.001,
      radSegs: 5,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    {
      pts: [[0.08, 0.38, 0.045], [0.12, 0.43, 0.105], [0.16, 0.45, 0.135]],
      rStart: 0.0045,
      rEnd: 0.001,
      radSegs: 5,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    {
      pts: [[0.2, 0.405, 0.105], [0.255, 0.435, 0.16], [0.29, 0.465, 0.18]],
      rStart: 0.0043,
      rEnd: 0.001,
      radSegs: 5,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    {
      pts: [[0.13, 0.43, -0.015], [0.18, 0.48, -0.055], [0.21, 0.515, -0.09]],
      rStart: 0.004,
      rEnd: 0.0009,
      radSegs: 5,
      palette: [0x55473a, 0x4a3e33, 0x41362c],
    },
    // 5 mossy root buttresses gripping the knoll naturally
    {
      pts: [
        [-0.004, 0.052, 0.008],
        [-0.072, 0.016, 0.052],
        [-0.142, -0.022, 0.09],
      ],
      rStart: 0.022,
      rEnd: 0.003,
      palette: [0x5c5342, 0x555b3c, 0x454a30],
    },
    {
      pts: [
        [0.008, 0.048, -0.008],
        [0.074, 0.012, -0.062],
        [0.132, -0.022, -0.096],
      ],
      rStart: 0.021,
      rEnd: 0.003,
      palette: [0x5c5342, 0x555b3c, 0x454a30],
    },
    {
      pts: [
        [-0.008, 0.042, -0.008],
        [-0.062, 0.008, -0.052],
        [-0.108, -0.022, -0.08],
      ],
      rStart: 0.018,
      rEnd: 0.003,
      palette: [0x5c5342, 0x555b3c, 0x454a30],
    },
    {
      pts: [
        [0.01, 0.036, 0.01],
        [0.058, 0.007, 0.056],
        [0.096, -0.018, 0.088],
      ],
      rStart: 0.016,
      rEnd: 0.003,
      palette: [0x5c5342, 0x555b3c, 0x454a30],
    },
    {
      pts: [
        [-0.01, 0.032, 0.012],
        [-0.022, 0.005, 0.078],
        [-0.028, -0.018, 0.118],
      ],
      rStart: 0.014,
      rEnd: 0.0025,
      palette: [0x5c5342, 0x555b3c, 0x454a30],
    },
  ];

  const branchGeometries = [];
  branchSpecs.forEach((b) => {
    const curve = new THREE.CatmullRomCurve3(b.pts.map((p) => new THREE.Vector3(...p)));
    const geo = createTaperedTubeGeometry(
      curve,
      12,
      b.radSegs || 6,
      b.rStart,
      b.rEnd,
      b.palette,
      b.flute || 0
    );
    branchGeometries.push(geo);
  });
  const branchGeo = mergeGeometriesSimple(branchGeometries);
  disposables.push(branchGeo);
  const branchMesh = new THREE.Mesh(branchGeo, barkMat);
  branchMesh.castShadow = true;
  branchMesh.receiveShadow = true;
  group.add(branchMesh);

  // Volumetric blossom cluster centers tied directly to twig tips (no solid mesh blobs!)
  const blossomClusters = [
    { pos: [-0.018, 0.512, -0.088], rx: 0.104, ry: 0.056, rz: 0.09, count: 38, warmBias: 0.78 },
    { pos: [-0.092, 0.506, 0.016], rx: 0.086, ry: 0.047, rz: 0.078, count: 34, warmBias: 0.68 },
    { pos: [0.052, 0.458, -0.012], rx: 0.094, ry: 0.049, rz: 0.082, count: 35, warmBias: 0.64 },
    { pos: [-0.158, 0.432, 0.058], rx: 0.082, ry: 0.044, rz: 0.073, count: 31, warmBias: 0.48 },
    { pos: [-0.238, 0.4, -0.048], rx: 0.09, ry: 0.046, rz: 0.078, count: 33, warmBias: 0.36 },
    { pos: [-0.168, 0.356, -0.068], rx: 0.08, ry: 0.04, rz: 0.068, count: 28, warmBias: 0.32 },
    { pos: [0.205, 0.47, -0.035], rx: 0.086, ry: 0.046, rz: 0.076, count: 34, warmBias: 0.84 },
    { pos: [0.272, 0.456, 0.066], rx: 0.086, ry: 0.046, rz: 0.076, count: 35, warmBias: 0.86 },
    { pos: [0.246, 0.41, 0.13], rx: 0.082, ry: 0.042, rz: 0.073, count: 31, warmBias: 0.78 },
    { pos: [0.154, 0.482, -0.068], rx: 0.08, ry: 0.042, rz: 0.07, count: 30, warmBias: 0.7 },
    { pos: [-0.065, 0.344, 0.114], rx: 0.064, ry: 0.035, rz: 0.058, count: 24, warmBias: 0.56 },
    { pos: [0.118, 0.36, 0.062], rx: 0.066, ry: 0.035, rz: 0.058, count: 22, warmBias: 0.46 },
  ];

  const totalFlorets = blossomClusters.reduce((sum, c) => sum + c.count, 0);
  const floretGeo = buildBlossomSprigGeometry();
  const floretMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.32,
    emissive: 0x18090d,
    emissiveIntensity: 0.16,
    sheen: 0.16,
    sheenColor: new THREE.Color(0xf3cbd2),
    side: THREE.DoubleSide,
  });
  const floretMesh = new THREE.InstancedMesh(floretGeo, floretMat, totalFlorets);
  floretMesh.castShadow = true;
  floretMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const blossomUp = new THREE.Vector3(0, 1, 0);
  const blossomOut = new THREE.Vector3();
  const warmSunPalette = [0xfff8eb, 0xfadadd, 0xf6ceba, 0xfceee5, 0xeea4ab];
  const shadedInnerPalette = [0xe3949c, 0xcf8e98, 0xdfa7b2, 0xf0d2cb, 0xc4a4be];

  let fIdx = 0;
  blossomClusters.forEach((cluster, cIdx) => {
    for (let k = 0; k < cluster.count; k++) {
      const seed = cIdx * 97 + k;
      const theta = seededRandom(seed * 7 + 3) * Math.PI * 2;
      const cosPhi = 2 * seededRandom(seed * 7 + 5) - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const radiusFactor =
        (0.18 + 0.82 * Math.sqrt(seededRandom(seed * 11 + 2))) *
        (1 + 0.12 * Math.sin(theta * 2 + cIdx * 0.8) + 0.07 * Math.cos(theta * 3 - cIdx));
      const offsetX = sinPhi * Math.cos(theta) * cluster.rx * radiusFactor;
      const offsetY = cosPhi * cluster.ry * radiusFactor;
      const offsetZ = sinPhi * Math.sin(theta) * cluster.rz * radiusFactor;

      const px = cluster.pos[0] + offsetX;
      const py = cluster.pos[1] + offsetY;
      const pz = cluster.pos[2] + offsetZ;

      dummy.position.set(px, py, pz);
      blossomOut.set(
        offsetX / cluster.rx,
        offsetY / cluster.ry,
        offsetZ / cluster.rz
      ).normalize();
      dummy.quaternion.setFromUnitVectors(blossomUp, blossomOut);
      dummy.rotateY(seededRandom(seed * 13 + 2) * Math.PI * 2);
      dummy.rotateX((seededRandom(seed * 13 + 1) - 0.5) * 0.42);
      dummy.rotateZ((seededRandom(seed * 13 + 3) - 0.5) * 0.42);
      const s = 0.92 + seededRandom(seed * 17 + 7) * 0.52;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      floretMesh.setMatrixAt(fIdx, dummy.matrix);

      const isSunlit = cosPhi > -0.05 && seededRandom(seed * 19) < cluster.warmBias + 0.2;
      const pal = isSunlit ? warmSunPalette : shadedInnerPalette;
      color.setHex(pal[(seed + k) % pal.length]);
      floretMesh.setColorAt(fIdx, color);
      fIdx++;
    }
  });
  floretMesh.instanceMatrix.needsUpdate = true;
  if (floretMesh.instanceColor) floretMesh.instanceColor.needsUpdate = true;
  group.add(floretMesh);
  disposables.push(floretGeo, floretMat);

  // Subtle delicate olive-sage inner leaves nestled lightly near lower bough forks
  const leafSpots = [
    [-0.085, 0.295, 0.015],
    [0.095, 0.33, -0.015],
    [-0.155, 0.33, -0.04],
    [0.145, 0.355, 0.06],
    [-0.035, 0.31, 0.065],
    [0.025, 0.39, -0.03],
  ];
  const leafCount = leafSpots.length * 10;
  const treeLeafGeo = buildFoliageLeafGeometry();
  const treeLeafMat = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.4,
    side: THREE.DoubleSide,
  });
  const treeLeafMesh = new THREE.InstancedMesh(treeLeafGeo, treeLeafMat, leafCount);
  const treeLeafPalette = [0x737a50, 0x899064, 0x5c643d, 0xa5a486];

  let tlIdx = 0;
  leafSpots.forEach(([lx, ly, lz], sIdx) => {
    for (let j = 0; j < 10; j++) {
      const ang = j * 2.4 + sIdx;
      const r = 0.012 + seededRandom(sIdx * 31 + j) * 0.038;
      dummy.position.set(
        lx + Math.cos(ang) * r,
        ly + (seededRandom(sIdx * 17 + j) - 0.5) * 0.035,
        lz + Math.sin(ang) * r
      );
      dummy.rotation.set(
        (seededRandom(sIdx * 13 + j) - 0.5) * 0.9,
        ang,
        (seededRandom(sIdx * 23 + j) - 0.5) * 0.6
      );
      dummy.scale.setScalar(0.65 + seededRandom(tlIdx + 7) * 0.45);
      dummy.updateMatrix();
      treeLeafMesh.setMatrixAt(tlIdx, dummy.matrix);
      color.setHex(treeLeafPalette[tlIdx % treeLeafPalette.length]);
      treeLeafMesh.setColorAt(tlIdx, color);
      tlIdx++;
    }
  });
  treeLeafMesh.instanceMatrix.needsUpdate = true;
  if (treeLeafMesh.instanceColor) treeLeafMesh.instanceColor.needsUpdate = true;
  group.add(treeLeafMesh);
  disposables.push(treeLeafGeo, treeLeafMat);

  // 3 delicate hanging blossom/moss vine garlands pivoted at branch attachment
  const vineSpecs = [
    {
      origin: [0.195, 0.378, 0.105],
      pts: [
        [0, 0, 0],
        [0.005, -0.046, 0.003],
        [-0.003, -0.092, 0.007],
      ],
      palette: [0x6e754a, 0xd8a8a9, 0xf1e6ce],
      phase: 0.4,
    },
    {
      origin: [-0.17, 0.352, -0.07],
      pts: [
        [0, 0, 0],
        [-0.006, -0.04, -0.002],
        [0.002, -0.078, 0.002],
      ],
      palette: [0x6e754a, 0xb7aed6, 0xede5f3],
      phase: 2.1,
    },
    {
      origin: [-0.052, 0.315, 0.105],
      pts: [
        [0, 0, 0],
        [0.004, -0.037, 0.003],
        [-0.003, -0.067, -0.001],
      ],
      palette: [0x6e754a, 0xecc2a5, 0xf6ecd8],
      phase: 3.7,
    },
  ];
  const garlandPivots = vineSpecs.map((vs) => {
    const curve = new THREE.CatmullRomCurve3(vs.pts.map((p) => new THREE.Vector3(...p)));
    const geo = createTaperedTubeGeometry(curve, 7, 4, 0.0042, 0.0015, vs.palette);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.position.set(...vs.origin);
    group.add(mesh);
    return { mesh, phase: vs.phase };
  });

  // 6 tiny suspended airborne sakura petals drifting softly beside the crown
  const airPetalSpecs = [
    { base: [-0.29, 0.46, 0.02], c: 0xf7ccd0, phase: 0.2, mode: "glide", size: 0.94 },
    { base: [-0.31, 0.36, -0.08], c: 0xde9497, phase: 1.7, mode: "spiral", size: 0.84 },
    { base: [0.16, 0.52, 0.12], c: 0xfff5e6, phase: 2.9, mode: "hover", size: 1.12 },
    { base: [0.33, 0.39, 0.09], c: 0xf7ccd0, phase: 4.1, mode: "glide", size: 1.05 },
    { base: [0.11, 0.36, 0.22], c: 0xf1cbb5, phase: 5.0, mode: "spiral", size: 1.18 },
    { base: [-0.21, 0.26, -0.02], c: 0xde9497, phase: 3.4, mode: "hover", size: 0.88 },
  ];
  const airPetalGeo = buildRoundPetalGeometry({ tintTip: false });
  airPetalGeo.scale(0.55, 0.55, 0.55);
  const airPetalMat = new THREE.MeshStandardMaterial({
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const airPetalMesh = new THREE.InstancedMesh(airPetalGeo, airPetalMat, airPetalSpecs.length);
  airPetalSpecs.forEach((ap, i) => {
    color.setHex(ap.c);
    airPetalMesh.setColorAt(i, color);
  });
  if (airPetalMesh.instanceColor) airPetalMesh.instanceColor.needsUpdate = true;
  group.add(airPetalMesh);
  disposables.push(airPetalGeo, airPetalMat);

  function updateAirPetals(elapsed, amp) {
    // Shared slowly veering breeze + gentle gust lift synchronized with organic motion
    const windAngle =
      0.22 + Math.sin(elapsed * 0.085) * 0.68 + Math.cos(elapsed * 0.047 + 1.15) * 0.34;
    const gustWave =
      0.5 + 0.5 * Math.sin(elapsed * 0.21 + 0.3) * Math.cos(elapsed * 0.13 + 0.85);
    const gust = Math.pow(Math.max(0, gustWave), 2.4);
    const windX = Math.cos(windAngle) * (0.026 + gust * 0.032);
    const windZ = Math.sin(windAngle) * (0.016 + gust * 0.02);

    for (let i = 0; i < airPetalSpecs.length; i++) {
      const ap = airPetalSpecs[i];
      const depthMul = 0.78 + ((ap.base[2] + 0.1) / 0.34) * 0.42;
      const p = ap.phase;

      let dx = amp * (windX * depthMul + Math.sin(elapsed * 0.42 + p) * 0.036);
      let dy = amp * (Math.cos(elapsed * 0.36 + p * 1.2) * 0.028 + gust * 0.022);
      let dz = amp * (windZ * depthMul + Math.cos(elapsed * 0.33 + p * 0.7) * 0.026);

      if (ap.mode === "glide") {
        dx += amp * Math.sin(elapsed * 0.24 + p * 0.8) * 0.045 * depthMul;
        dy += amp * Math.sin(elapsed * 0.54 + p) * 0.012;
      } else if (ap.mode === "spiral") {
        const theta = elapsed * 0.68 + p;
        dx += amp * Math.cos(theta) * 0.024 * depthMul;
        dz += amp * Math.sin(theta) * 0.024 * depthMul;
        dy += amp * Math.sin(elapsed * 0.28 + p) * 0.024;
      } else {
        // Hovering eddies near the crown
        const pause = 0.5 + 0.5 * Math.sin(elapsed * 0.44 + p);
        dy += amp * (pause * 0.026 + Math.sin(elapsed * 0.75 + p) * 0.008);
        dx += amp * Math.cos(elapsed * 0.31 + p) * 0.022;
      }

      dummy.position.set(ap.base[0] + dx, ap.base[1] + dy, ap.base[2] + dz);
      dummy.rotation.set(
        0.35 + amp * (Math.sin(elapsed * 0.76 + p) * 0.42 + Math.cos(elapsed * 0.39 + p) * 0.18),
        p + amp * (elapsed * (ap.mode === "spiral" ? 0.44 : 0.24) + Math.sin(elapsed * 0.35 + p) * 0.5),
        0.2 + amp * Math.cos(elapsed * 0.68 + p * 1.3) * 0.48
      );
      dummy.scale.setScalar(ap.size);
      dummy.updateMatrix();
      airPetalMesh.setMatrixAt(i, dummy.matrix);
    }
    airPetalMesh.instanceMatrix.needsUpdate = true;
  }
  updateAirPetals(0, 0);

  return {
    group,
    update(elapsed) {
      group.rotation.z = Math.sin(elapsed * 0.38 + 0.6) * 0.012;
      group.rotation.x = Math.cos(elapsed * 0.31 + 1.2) * 0.006;
      for (let i = 0; i < garlandPivots.length; i++) {
        const g = garlandPivots[i];
        g.mesh.rotation.z = Math.sin(elapsed * 0.9 + g.phase) * 0.028;
        g.mesh.rotation.x = Math.cos(elapsed * 0.75 + g.phase) * 0.022;
      }
      updateAirPetals(elapsed, 1.0);
    },
    reset() {
      group.rotation.set(0, 0, 0);
      for (let i = 0; i < garlandPivots.length; i++) {
        garlandPivots[i].mesh.rotation.set(0, 0, 0);
      }
      updateAirPetals(0, 0);
    },
  };
}

/**
 * Tiny fallen blossom petals resting softly across the mossy meadow.
 */
function createFallenPetals(disposables) {
  const petalSpecs = [
    { x: -0.52, z: -0.14, c: 0xde9497, s: 0.9 },
    { x: -0.39, z: -0.16, c: 0xf6ecd8, s: 0.8 },
    { x: -0.44, z: -0.28, c: 0xecc2a5, s: 0.85 },
    { x: -0.56, z: -0.25, c: 0xde9497, s: 0.75 },
    { x: -0.34, z: -0.24, c: 0xb7aed6, s: 0.8 },
    { x: -0.49, z: -0.08, c: 0xf6ecd8, s: 0.78 },
    { x: -0.29, z: -0.12, c: 0xe7a8aa, s: 0.82 },
    { x: -0.61, z: -0.16, c: 0xf6ecd8, s: 0.72 },
    { x: -0.37, z: -0.31, c: 0xecc2a5, s: 0.74 },
    { x: 0.27, z: 0.16, c: 0xe7a8aa, s: 0.76 },
    { x: 0.24, z: 0.23, c: 0xf6ecd8, s: 0.74 },
    { x: 0.35, z: 0.12, c: 0xb7aed6, s: 0.7 },
  ];

  const geo = buildRoundPetalGeometry({ tintTip: false });
  geo.scale(0.78, 0.78, 0.78);
  const mat = new THREE.MeshStandardMaterial({
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, petalSpecs.length);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  petalSpecs.forEach((p, i) => {
    const y = sampleMossHeight(p.x, p.z) + 0.004;
    dummy.position.set(p.x, y, p.z);
    dummy.rotation.set(
      (seededRandom(i + 701) - 0.5) * 0.2,
      seededRandom(i + 709) * Math.PI * 2,
      (seededRandom(i + 719) - 0.5) * 0.2
    );
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.setHex(p.c);
    mesh.setColorAt(i, color);
  });

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  disposables.push(geo, mat);
  return mesh;
}

/**
 * Single naturally formed geological rock underside:
 * - Organic 3D fBm warped sedimentary shelves & deep vertical erosion crevices (no stacked plates)
 * - Undercut overhang beneath moss blanket & asymmetrical rocky shoulders (no overlapping chunks)
 * - Normal-driven integrated cliff moss growing naturally across upward-facing rock ledges
 */
function createSoilUnderside(rockAlbedo, earthBump, disposables) {
  const height = 0.68;
  const geo = new THREE.CylinderGeometry(1.0, 0.06, height, 92, 38, false);
  const pos = geo.attributes.position;
  const crackScores = new Float32Array(pos.count);
  const tValues = new Float32Array(pos.count);
  const shelfValues = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const radialLen = Math.sqrt(vx * vx + vz * vz);
    const angle = Math.atan2(vz, vx);
    const t = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    tValues[i] = t;

    const unitX = radialLen > 1e-5 ? vx / radialLen : 0;
    const unitZ = radialLen > 1e-5 ? vz / radialLen : 0;

    // Wide saucer-rock overhang -> deep sculpted craggy limestone body -> off-center keel lobe
    const baseTaper =
      t > 0.85
        ? 0.81 + 0.17 * smoothstep(0.85, 1.0, t)
        : t > 0.3
          ? 0.49 + 0.32 * Math.pow((t - 0.3) / 0.55, 0.62)
          : 0.22 + 0.27 * Math.pow(t / 0.3, 0.82);

    const targetR = footprintRadius(angle) * 0.94 * baseTaper;

    // Warped 3D strata field + stepped sedimentary ledges without uniform rings
    const strataWarp = fbm3D(unitX * 1.9 + 1.3, t * 2.5, unitZ * 1.9 - 0.8, 3);
    const strataField =
      Math.sin(t * Math.PI * 3.1 + strataWarp * 3.2 + Math.sin(angle * 2.0) * 0.24) +
      0.34 * Math.sin(t * Math.PI * 6.2 + strataWarp * 4.4 + Math.cos(angle * 3.0) * 0.18);
    const shelfStep = strataField * 0.044 * smoothstep(0.08, 0.92, t);
    shelfValues[i] = strataField;

    // Eroded vertical cliff cracks & crevices
    const crackRaw = fbm3D(unitX * 3.8 + 5.2, t * 1.5, unitZ * 3.8 - 3.1, 2);
    const crackCrease = Math.pow(Math.max(0, 1.0 - Math.abs(crackRaw) * 2.4), 1.8);
    crackScores[i] = crackCrease;

    const microCrag = fbm3D(unitX * 4.8 - 1.7, t * 5.2, unitZ * 4.8 + 2.9, 2) * 0.072;

    // Asymmetric rocky limestone shoulders matching reference silhouette
    const shoulderFrontLeft =
      Math.max(0, Math.cos(angle - 2.38)) *
      smoothstep(0.24, 0.62, t) *
      (1.0 - smoothstep(0.62, 0.91, t));
    const shoulderRight =
      Math.max(0, Math.cos(angle + 0.45)) *
      smoothstep(0.3, 0.64, t) *
      (1.0 - smoothstep(0.64, 0.92, t));
    const lowerCrag =
      Math.max(0, Math.cos(angle - 1.1)) *
      smoothstep(0.05, 0.34, t) *
      (1.0 - smoothstep(0.34, 0.6, t));

    const keelShiftX = Math.pow(1.0 - t, 1.15) * 0.14;
    const keelShiftZ = Math.pow(1.0 - t, 1.15) * -0.08;

    const rimFade = 1.0 - smoothstep(0.91, 1.0, t);
    const finalR =
      radialLen > 1e-5
        ? targetR *
            (1.0 +
              (shelfStep + microCrag - crackCrease * 0.085) * rimFade) +
          (shoulderFrontLeft * 0.22 + shoulderRight * 0.21 + lowerCrag * 0.15) * rimFade
        : 0;

    const x = unitX * finalR + keelShiftX;
    const z = unitZ * finalR + keelShiftZ;
    const y = (t - 1.0) * height + 0.012 + strataField * 0.008 * rimFade;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();

  // Color rock faces, crevices & upward-facing moss ledges using computed normals
  const normAttr = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);

  const cOverhangAo = new THREE.Color(0x514333);
  const cCreviceShadow = new THREE.Color(0x3a2e23);
  const cCreviceMoss = new THREE.Color(0x5c6639);
  const cSunMoss = new THREE.Color(0x7c844f);
  const cSandRock = new THREE.Color(0xdcc7a4);
  const cWarmStone = new THREE.Color(0xaa9272);
  const cDeepEarth = new THREE.Color(0x5e4c3b);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const t = tValues[i];
    const ny = normAttr.getY(i);
    const nx = normAttr.getX(i);
    const nz = normAttr.getZ(i);
    const crack = crackScores[i];
    const shelf = shelfValues[i];

    const sunSide = smoothstep(-0.55, 0.72, nx * 0.72 + nz * 0.5);

    tmpColor
      .copy(cCreviceShadow)
      .lerp(cDeepEarth, smoothstep(0.0, 0.34, t))
      .lerp(cWarmStone, smoothstep(0.26, 0.68, t) * (0.72 + 0.28 * sunSide))
      .lerp(cSandRock, smoothstep(0.62, 0.91, t) * (0.55 + 0.45 * sunSide));

    // Creeping moss on upward-facing rocky shelves and damp upper crevices
    const ledgeMoss = smoothstep(0.18, 0.54, ny) * (1.0 - smoothstep(0.88, 0.97, t));
    const upperVineMoss = smoothstep(0.66, 0.96, t) * smoothstep(0.28, 0.78, crack);
    const mossMix = Math.min(0.92, Math.max(ledgeMoss, upperVineMoss * 0.78));
    if (mossMix > 0.04) {
      tmpColor.lerp(cCreviceMoss.clone().lerp(cSunMoss, sunSide * 0.68), mossMix);
    }

    // Deep overhang AO beneath moss blanket + vertical fracture shadow
    const overhangShade = smoothstep(0.84, 0.99, t);
    tmpColor.lerp(cOverhangAo, overhangShade * 0.55);
    if (crack > 0.18) {
      tmpColor.lerp(cCreviceShadow, Math.min(0.62, crack * 0.58));
    }

    const shelfAo = smoothstep(-1.1, 1.1, shelf);
    tmpColor.multiplyScalar(0.8 + shelfAo * 0.22);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: rockAlbedo,
    bumpMap: earthBump,
    bumpScale: 0.046,
    roughness: 0.97,
    metalness: 0.0,
    envMapIntensity: 0.36,
    flatShading: false,
  });

  disposables.push(geo, mat);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "SoilUnderside";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Varied, naturally curved and forked exposed roots + mossy cliff vines matching rock depth.
 */
function createHangingRoots(disposables) {
  const group = new THREE.Group();
  group.name = "HangingRoots";

  const rootMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });
  disposables.push(rootMat);

  const rootCurves = [
    // Prominent gnarled left-center forked root bundle emerging from cliff shelf
    {
      pts: [
        [-0.22, -0.32, 0.22],
        [-0.27, -0.5, 0.24],
        [-0.29, -0.68, 0.2],
        [-0.34, -0.82, 0.22],
      ],
      rStart: 0.02,
      rEnd: 0.0022,
    },
    {
      pts: [
        [-0.26, -0.48, 0.24],
        [-0.19, -0.62, 0.26],
        [-0.17, -0.76, 0.24],
      ],
      rStart: 0.011,
      rEnd: 0.0018,
    },
    {
      pts: [
        [-0.29, -0.62, 0.21],
        [-0.36, -0.71, 0.16],
        [-0.39, -0.78, 0.15],
      ],
      rStart: 0.008,
      rEnd: 0.0016,
    },
    // Deep center-bottom root keel tendrils
    {
      pts: [
        [0.12, -0.5, 0.04],
        [0.15, -0.67, 0.08],
        [0.11, -0.85, 0.04],
        [0.14, -0.99, 0.06],
      ],
      rStart: 0.019,
      rEnd: 0.002,
    },
    {
      pts: [
        [0.14, -0.65, 0.07],
        [0.24, -0.76, 0.11],
        [0.27, -0.89, 0.09],
      ],
      rStart: 0.01,
      rEnd: 0.0018,
    },
    {
      pts: [
        [-0.04, -0.56, 0.14],
        [-0.07, -0.7, 0.17],
        [-0.03, -0.83, 0.15],
      ],
      rStart: 0.011,
      rEnd: 0.0018,
    },
    // Right-rim & back-left hanging leafy moss vines draping off cliff edges
    {
      pts: [
        [0.78, -0.02, 0.06],
        [0.84, -0.18, 0.09],
        [0.81, -0.35, 0.07],
      ],
      rStart: 0.011,
      rEnd: 0.002,
      palette: [0x61693f, 0x737b4b, 0x4b5233],
    },
    {
      pts: [
        [0.68, -0.05, 0.28],
        [0.72, -0.22, 0.3],
        [0.69, -0.4, 0.27],
      ],
      rStart: 0.01,
      rEnd: 0.0018,
      palette: [0x676f45, 0x7a8252, 0x4b5233],
    },
    {
      pts: [
        [0.54, -0.18, -0.14],
        [0.58, -0.33, -0.17],
        [0.54, -0.46, -0.14],
      ],
      rStart: 0.009,
      rEnd: 0.0018,
      palette: [0x5d663f, 0x6f774c, 0x4b5233],
    },
    {
      pts: [
        [-0.78, -0.02, 0.16],
        [-0.82, -0.15, 0.19],
        [-0.78, -0.29, 0.17],
      ],
      rStart: 0.01,
      rEnd: 0.0018,
      palette: [0x5d663f, 0x6f774c, 0x4b5233],
    },
  ];

  rootCurves.forEach((spec) => {
    const curve = new THREE.CatmullRomCurve3(spec.pts.map((p) => new THREE.Vector3(...p)));
    const geo = createTaperedTubeGeometry(
      curve,
      12,
      6,
      spec.rStart,
      spec.rEnd,
      spec.palette
    );
    disposables.push(geo);
    group.add(new THREE.Mesh(geo, rootMat));
  });

  return group;
}

/**
 * Curved ribbon grass blade geometry supporting fine turf and taller breeze reeds.
 */
function buildGrassBladeGeometry({ width = 0.01, height = 0.088, curveZ = 0.028, twist = 0.18 } = {}) {
  const geo = new THREE.PlaneGeometry(width, height, 2, 5);
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cBase = new THREE.Color(0x454a30);
  const cMid = new THREE.Color(0x737a50);
  const cTip = new THREE.Color(0xb8b694);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const t = Math.max(0, Math.min(1, vy / height));

    const widthScale = Math.pow(Math.max(0, 1 - t), 0.72);
    const midribFold = Math.abs(vx) * 0.55 * (1.0 - t * 0.5);
    const x = vx * widthScale + Math.pow(t, 1.55) * width * twist;
    const z = Math.pow(t, 1.78) * curveZ - midribFold + Math.sin(t * Math.PI) * width * 0.12;
    const y = vy * (1.0 - t * 0.06);

    pos.setXYZ(i, x, y, z);

    if (t < 0.45) {
      tmp.copy(cBase).lerp(cMid, t / 0.45);
    } else {
      tmp.copy(cMid).lerp(cTip, (t - 0.45) / 0.55);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slender meadow grass stalk tipped with tiny warm-cream seed panicles.
 */
function buildSeedStalkGeometry() {
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.004, 0.075, 0.012),
    new THREE.Vector3(0.008, 0.145, 0.036),
    new THREE.Vector3(0.01, 0.195, 0.068),
  ]);
  const parts = [
    createTaperedTubeGeometry(stemCurve, 8, 4, 0.0024, 0.001, [0x4c5435, 0x7a8055, 0xbdb696]),
  ];

  const seedPoints = [
    [0.008, 0.158, 0.044],
    [0.012, 0.172, 0.052],
    [0.007, 0.184, 0.06],
    [0.01, 0.196, 0.07],
  ];
  seedPoints.forEach(([sx, sy, sz], idx) => {
    const grain = new THREE.SphereGeometry(0.0046 - idx * 0.0004, 6, 5);
    grain.scale(0.65, 1.45, 0.65);
    grain.rotateX(0.45);
    grain.translate(sx, sy, sz);
    const cols = new Float32Array(grain.attributes.position.count * 3);
    for (let c = 0; c < cols.length; c += 3) {
      cols[c] = 0.94;
      cols[c + 1] = 0.89;
      cols[c + 2] = 0.76;
    }
    grain.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    parts.push(grain);
  });

  return mergeGeometriesSimple(parts);
}

/**
 * Graceful arched fern frond with serrated leaflet silhouette & root-to-tip gradient.
 */
function buildFernFrondGeometry() {
  const geo = new THREE.PlaneGeometry(0.042, 0.16, 2, 7);
  geo.translate(0, 0.08, 0);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cStem = new THREE.Color(0x454a30);
  const cLeaf = new THREE.Color(0x737a50);
  const cTip = new THREE.Color(0xa5a486);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const t = Math.max(0, Math.min(1, vy / 0.16));

    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const serration = 0.72 + 0.28 * Math.abs(Math.sin(t * Math.PI * 6.5));
    const x = vx * envelope * serration;
    const z = Math.pow(t, 1.65) * 0.072;
    const y = vy * (1.0 - t * 0.12);

    pos.setXYZ(i, x, y, z);

    if (t < 0.4) {
      tmp.copy(cStem).lerp(cLeaf, t / 0.4);
    } else {
      tmp.copy(cLeaf).lerp(cTip, (t - 0.4) / 0.6);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft, rounded clover leaflet geometry.
 */
function buildCloverLeafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.015, 0.008, -0.02, 0.026, -0.004, 0.03);
  shape.bezierCurveTo(0, 0.031, 0, 0.024, 0, 0.024);
  shape.bezierCurveTo(0, 0.024, 0, 0.031, 0.004, 0.03);
  shape.bezierCurveTo(0.02, 0.026, 0.015, 0.008, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 5);
  geo.rotateX(-Math.PI * 0.47);
  return geo;
}

/**
 * Small botanical foliage leaf for grounding flower clusters.
 */
function buildFoliageLeafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.014, 0.012, -0.016, 0.034, 0, 0.048);
  shape.bezierCurveTo(0.016, 0.034, 0.014, 0.012, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 5);
  geo.rotateX(-Math.PI * 0.34);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const dist = Math.abs(pos.getZ(i)) / 0.048;
    pos.setY(i, pos.getY(i) - dist * dist * 0.008);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slender bowed botanical stem geometry.
 */
function buildCurvedStemGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.005, 0.35, 0.007),
    new THREE.Vector3(0.011, 0.72, 0.014),
    new THREE.Vector3(0.017, 1.0, 0.02),
  ]);
  return createTaperedTubeGeometry(curve, 7, 5, 0.006, 0.0036, [
    0x4c5435,
    0x666f46,
    0x7e8758,
  ]);
}

/**
 * Sculpted 3D cupped & gently recurved petal with subtle base-to-tip shading
 * (soft deeper throat -> luminous petal edge) for botanical dimensionality.
 */
function buildRoundPetalGeometry({ tintTip = true } = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.017, 0.01, -0.021, 0.031, -0.009, 0.039);
  shape.bezierCurveTo(-0.005, 0.044, -0.001, 0.041, 0, 0.037);
  shape.bezierCurveTo(0.001, 0.041, 0.005, 0.044, 0.009, 0.039);
  shape.bezierCurveTo(0.021, 0.031, 0.017, 0.01, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 11);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(tintTip ? 0xd9d2cc : 0xffffff);
  const cEdge = new THREE.Color(0xffffff);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const dist = Math.min(1, Math.abs(pz) / 0.041);
    const cup = Math.sin(dist * Math.PI * 0.85) * 0.009 - Math.pow(dist, 3) * 0.0042;
    const fold = Math.abs(px) * 0.18;
    pos.setY(i, pos.getY(i) + cup + fold);

    tmp.copy(cBase).lerp(cEdge, smoothstep(0.08, 0.75, dist));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted ray petal with subtle radial lift and gradient shading for Butter Yellow daisies.
 */
function buildDaisyPetalGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.0085, 0.011, -0.0095, 0.035, 0, 0.044);
  shape.bezierCurveTo(0.0095, 0.035, 0.0085, 0.011, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 9);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(0xdfd3be);
  const cEdge = new THREE.Color(0xffffff);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const dist = Math.min(1, Math.abs(pos.getZ(i)) / 0.044);
    pos.setY(i, pos.getY(i) + Math.sin(dist * Math.PI) * 0.0058 - Math.pow(dist, 3) * 0.003);
    tmp.copy(cBase).lerp(cEdge, smoothstep(0.05, 0.72, dist));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Elongated floret for Muted Lavender blossom spikes.
 */
function buildLavenderPetalGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.0095, 0.007, -0.01, 0.026, 0, 0.034);
  shape.bezierCurveTo(0.01, 0.026, 0.0095, 0.007, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 8);
  geo.rotateX(-Math.PI * 0.32);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Delicate nodding woodland bellflower cup geometry.
 */
function buildBellflowerGeometry() {
  const geo = new THREE.CylinderGeometry(0.004, 0.017, 0.03, 9, 3, true);
  geo.translate(0, -0.015, 0);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(0xd5cedb);
  const cLip = new THREE.Color(0xffffff);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = Math.min(1, Math.max(0, -vy / 0.03));
    const flare = 1.0 + Math.pow(t, 2) * 0.32 + 0.14 * Math.sin(Math.atan2(vz, vx) * 5.0) * t;
    pos.setXYZ(i, vx * flare, vy, vz * flare);

    tmp.copy(cBase).lerp(cLip, smoothstep(0.15, 0.9, t));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Moss-covered boulder geometry blending olive-moss upper crown with warm sandstone sides.
 */
function buildMossStoneGeometry(
  mossRatio = 0.52,
  stoneHex = 0xc3b9a3,
  mossHex = 0x737a50
) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cStoneDark = new THREE.Color(stoneHex).multiplyScalar(0.76);
  const cStoneLight = new THREE.Color(stoneHex);
  const cMossDark = new THREE.Color(mossHex).multiplyScalar(0.76);
  const cMossTop = new THREE.Color(mossHex).lerp(new THREE.Color(0xa5a486), 0.35);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const facet =
      1.0 +
      0.13 * Math.sin(vx * 3.1 + vz * 2.4) +
      0.08 * Math.cos(vy * 4.2 - vx * 2.7);
    pos.setXYZ(i, vx * facet, vy * facet, vz * facet);

    const mossMask = smoothstep(0.18 - mossRatio * 0.45, 0.62 - mossRatio * 0.35, vy);
    const stoneShade = smoothstep(-0.8, 0.5, vy);
    tmp.copy(cStoneDark).lerp(cStoneLight, stoneShade);

    const mossShade = smoothstep(0.1, 0.9, vy);
    const cMoss = cMossDark.clone().lerp(cMossTop, mossShade);
    tmp.lerp(cMoss, mossMask);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Fluted parasol mushroom cap with soft margin wave & underside gill darkening.
 */
function buildMushroomCapGeometry() {
  const geo = new THREE.SphereGeometry(1, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cRim = new THREE.Color(0xdfd3c4);
  const cCrown = new THREE.Color(0xffffff);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const angle = Math.atan2(vz, vx);
    const edgeWave = (1.0 - Math.max(0, vy)) * 0.1 * Math.sin(angle * 7.0);
    pos.setXYZ(i, vx * (1 + edgeWave * 0.5), vy * 0.68 + edgeWave * 0.25, vz * (1 + edgeWave * 0.5));

    tmp.copy(cRim).lerp(cCrown, smoothstep(-0.15, 0.65, vy));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Miniature mushrooms tucked naturally in cozy clusters beside tree roots and shaded stones.
 */
function createMiniatureMushrooms(disposables) {
  const group = new THREE.Group();
  group.name = "MiniatureMushrooms";

  const mushroomSpecs = [
    // Root-hollow cluster under tree & left boulders
    { ...polarMeadow(2.88, 0.72), h: 0.074, r: 0.034, tiltX: 0.1, tiltZ: -0.09, capColor: 0xe3cfc0 },
    { ...polarMeadow(2.94, 0.69), h: 0.052, r: 0.025, tiltX: -0.08, tiltZ: 0.12, capColor: 0xf1e6ce },
    { ...polarMeadow(3.32, 0.68), h: 0.058, r: 0.027, tiltX: 0.12, tiltZ: -0.09, capColor: 0xc99684 },
    { ...polarMeadow(3.26, 0.64), h: 0.04, r: 0.02, tiltX: -0.08, tiltZ: 0.14, capColor: 0xf1e6ce },
    // Right meadow stone shade cluster
    { ...polarMeadow(0.18, 0.78), h: 0.068, r: 0.032, tiltX: -0.1, tiltZ: 0.1, capColor: 0xc99684 },
    { ...polarMeadow(0.24, 0.75), h: 0.048, r: 0.023, tiltX: 0.11, tiltZ: -0.12, capColor: 0xe6daca },
    // Back-right ridge cluster
    { ...polarMeadow(5.98, 0.74), h: 0.06, r: 0.026, tiltX: -0.11, tiltZ: 0.12, capColor: 0xc99684 },
    { ...polarMeadow(6.05, 0.78), h: 0.044, r: 0.02, tiltX: 0.1, tiltZ: -0.13, capColor: 0xf1e6ce },
    { ...polarMeadow(5.92, 0.7), h: 0.034, r: 0.015, tiltX: -0.06, tiltZ: -0.1, capColor: 0xe6daca },
    // Front-left fern pocket mushrooms
    { ...polarMeadow(2.58, 0.72), h: 0.044, r: 0.021, tiltX: 0.09, tiltZ: 0.11, capColor: 0xf1e6ce },
  ];

  const stemGeo = new THREE.CylinderGeometry(0.0036, 0.0054, 1, 6);
  stemGeo.translate(0, 0.5, 0);
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0xf1e6ce,
    roughness: 0.9,
    metalness: 0.0,
  });
  const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, mushroomSpecs.length);
  stemMesh.castShadow = true;

  const capGeo = buildMushroomCapGeometry();
  const capMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const capMesh = new THREE.InstancedMesh(capGeo, capMat, mushroomSpecs.length);
  capMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  mushroomSpecs.forEach((m, i) => {
    const baseY = sampleMossHeight(m.x, m.z) - 0.008;
    dummy.position.set(m.x, baseY, m.z);
    dummy.rotation.set(m.tiltX, seededRandom(i + 501) * Math.PI, m.tiltZ);
    dummy.scale.set(1, m.h, 1);
    dummy.updateMatrix();
    stemMesh.setMatrixAt(i, dummy.matrix);

    const capTop = new THREE.Vector3(0, 1, 0).applyMatrix4(dummy.matrix);
    dummy.position.copy(capTop);
    dummy.scale.setScalar(m.r);
    dummy.updateMatrix();
    capMesh.setMatrixAt(i, dummy.matrix);

    color.setHex(m.capColor);
    capMesh.setColorAt(i, color);
  });

  stemMesh.instanceMatrix.needsUpdate = true;
  capMesh.instanceMatrix.needsUpdate = true;
  if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
  group.add(stemMesh, capMesh);
  disposables.push(stemGeo, stemMat, capGeo, capMat);
  return group;
}

/**
 * Soft radial dark-olive contact-shadow decals anchored onto terrain underneath props
 * so stones, ferns, flowers, cairn, and tree roots feel visually grounded.
 */
function createContactShadows(aoTexture, specs, disposables) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI * 0.5);

  const mat = new THREE.MeshBasicMaterial({
    map: aoTexture,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, specs.length);
  mesh.name = "GroundContactAO";

  const dummy = new THREE.Object3D();
  specs.forEach((s, i) => {
    const y = sampleMossHeight(s.x, s.z) + 0.0025;
    dummy.position.set(s.x, y, s.z);
    dummy.rotation.set(0, s.rot || 0, 0);
    dummy.scale.set(s.sx, 1, s.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });

  mesh.instanceMatrix.needsUpdate = true;
  disposables.push(geo, mat);
  return mesh;
}

/**
 * Layered botanical ecosystem with 3 grass scales, arched ferns, clovers,
 * 5 wildflower species (wild rose, daisy, lavender spike, ivory anemone & nodding bellflowers),
 * and moss-covered stones—leaving the central clearing (r < 0.44) open for Milestone 3.
 */
function createBotanicalDetails(earthBump, windUniforms, disposables) {
  const group = new THREE.Group();
  group.name = "BotanicalDetails";

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1A. Organic Meadow Turf Clusters with Natural Density Variation (3 to 8 blades per pocket)
  const tuftPolar = [
    [2.78, 0.72, 7], [2.95, 0.84, 5], [3.12, 0.78, 8], [3.28, 0.86, 4], [2.62, 0.82, 6],
    [2.38, 0.76, 7], [2.18, 0.85, 4], [2.02, 0.68, 5], [2.48, 0.62, 3], [3.08, 0.6, 4],
    [1.78, 0.78, 6], [1.56, 0.72, 4], [1.32, 0.82, 7], [1.1, 0.74, 5], [1.45, 0.58, 3],
    [0.05, 0.84, 7], [-0.14, 0.78, 5], [0.22, 0.86, 6], [0.42, 0.88, 4], [0.76, 0.84, 5],
    [0.92, 0.78, 4], [0.12, 0.62, 3], [-0.28, 0.66, 4],
    [5.85, 0.78, 6], [5.62, 0.86, 8], [5.4, 0.72, 5], [5.15, 0.84, 6], [4.88, 0.74, 5],
    [4.62, 0.82, 4], [5.52, 0.58, 3], [4.95, 0.58, 3],
    [4.35, 0.76, 6], [4.12, 0.84, 7], [3.88, 0.78, 5], [3.62, 0.86, 6], [3.46, 0.72, 5],
  ];
  const tuftSeeds = tuftPolar
    .map(([a, rf, count]) => ({ ...polarMeadow(a, rf), count }))
    .filter((pt) => samplePondBasin(pt.x, pt.z) < 0.35);

  const bladeCount = tuftSeeds.reduce((sum, pt) => sum + pt.count, 0);
  const bladeGeo = buildGrassBladeGeometry({ width: 0.0125, height: 0.088, curveZ: 0.028, twist: 0.22 });
  const bladeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.89,
    metalness: 0.0,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
  });
  applyBreezeSway(bladeMat, windUniforms, { minY: 0.012, maxY: 0.16, ampZ: 0.014 });
  const bladeMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
  bladeMesh.castShadow = true;

  const bladeTints = [0xffffff, 0xeef0dd, 0xdbe0c4, 0xcfd4b2, 0xe5e3c8];
  let bladeIdx = 0;

  tuftSeeds.forEach(({ x: cx, z: cz, count }, tIdx) => {
    for (let b = 0; b < count; b++) {
      const ang = b * 2.39996 + seededRandom(tIdx * 13 + b) * 0.9;
      const dist = 0.006 + Math.pow(seededRandom(tIdx * 17 + b), 0.75) * 0.056;
      const bx = cx + Math.cos(ang) * dist;
      const bz = cz + Math.sin(ang) * dist;
      const by = sampleMossHeight(bx, bz) - 0.012;

      const s = 0.62 + seededRandom(tIdx * 29 + b) * 0.64;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(
        0.08 + seededRandom(tIdx * 23 + b) * 0.28,
        ang + (seededRandom(tIdx * 19 + b) - 0.5) * 0.85,
        (seededRandom(tIdx * 37 + b) - 0.5) * 0.1
      );
      dummy.scale.set(
        s * (0.85 + seededRandom(bladeIdx + 17) * 0.3),
        s * (0.76 + seededRandom(bladeIdx + 31) * 0.48),
        s
      );
      dummy.updateMatrix();
      bladeMesh.setMatrixAt(bladeIdx, dummy.matrix);

      color.setHex(bladeTints[(tIdx * 3 + b) % bladeTints.length]);
      bladeMesh.setColorAt(bladeIdx, color);
      bladeIdx++;
    }
  });
  bladeMesh.instanceMatrix.needsUpdate = true;
  if (bladeMesh.instanceColor) bladeMesh.instanceColor.needsUpdate = true;
  group.add(bladeMesh);
  disposables.push(bladeGeo, bladeMat);

  // Fuzzy overhanging moss-edge turf blades softening the cliff perimeter silhouette
  const rimTuftCount = 108;
  const rimTuftMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, rimTuftCount);
  for (let i = 0; i < rimTuftCount; i++) {
    const angle = (i / rimTuftCount) * Math.PI * 2 + (seededRandom(i + 911) - 0.5) * 0.08;
    const rf = 0.9 + seededRandom(i + 919) * 0.08;
    const pt = polarMeadow(angle, rf);
    const by = sampleMossHeight(pt.x, pt.z) - 0.014;
    const s = 0.48 + seededRandom(i + 929) * 0.48;
    dummy.position.set(pt.x, by, pt.z);
    dummy.rotation.set(0.32 + seededRandom(i + 937) * 0.24, angle, 0);
    dummy.scale.set(s * 1.1, s * 0.72, s);
    dummy.updateMatrix();
    rimTuftMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(bladeTints[i % bladeTints.length]);
    rimTuftMesh.setColorAt(i, color);
  }
  rimTuftMesh.instanceMatrix.needsUpdate = true;
  if (rimTuftMesh.instanceColor) rimTuftMesh.instanceColor.needsUpdate = true;
  group.add(rimTuftMesh);

  // 1B. Sweeping Arching Accent Reeds (48 blades)
  const tallPolar = [
    [2.7, 0.77], [2.74, 0.75], [3.2, 0.85], [0.02, 0.8], [-0.04, 0.82],
    [0.92, 0.76], [1.85, 0.76], [3.85, 0.79], [5.02, 0.78], [5.46, 0.75],
    [3.52, 0.74], [2.35, 0.74], [1.3, 0.78], [5.75, 0.77], [4.25, 0.75],
    [0.32, 0.84],
  ];
  const tallBladeGeo = buildGrassBladeGeometry({ width: 0.013, height: 0.142, curveZ: 0.052, twist: -0.22 });
  const tallBladeMesh = new THREE.InstancedMesh(tallBladeGeo, bladeMat, tallPolar.length * 3);
  tallBladeMesh.castShadow = true;

  let tallIdx = 0;
  tallPolar.forEach(([a, rf], idx) => {
    const center = polarMeadow(a, rf);
    for (let k = 0; k < 3; k++) {
      const ang = k * 2.1 + seededRandom(idx * 7 + k) * 0.9;
      const dist = 0.008 + seededRandom(idx * 11 + k) * 0.028;
      const bx = center.x + Math.cos(ang) * dist;
      const bz = center.z + Math.sin(ang) * dist;
      const by = sampleMossHeight(bx, bz) - 0.014;
      const s = 0.74 + seededRandom(idx * 19 + k) * 0.46;

      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0.12 + seededRandom(idx + k) * 0.18, ang, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      tallBladeMesh.setMatrixAt(tallIdx, dummy.matrix);

      color.setHex(bladeTints[(idx + k) % bladeTints.length]);
      tallBladeMesh.setColorAt(tallIdx, color);
      tallIdx++;
    }
  });
  tallBladeMesh.instanceMatrix.needsUpdate = true;
  if (tallBladeMesh.instanceColor) tallBladeMesh.instanceColor.needsUpdate = true;
  group.add(tallBladeMesh);
  disposables.push(tallBladeGeo);

  // 1C. Delicate Wispy Seed-Head Meadow Grass (16 stalks catching silhouette light along outer ridges)
  const seedStalkPolar = [
    [2.82, 0.82], [2.98, 0.86], [2.36, 0.81], [1.74, 0.82],
    [0.12, 0.83], [-0.1, 0.84], [5.8, 0.83], [5.55, 0.85],
    [5.06, 0.8], [4.76, 0.81], [4.18, 0.83], [3.58, 0.84],
    [3.88, 0.72], [2.15, 0.76], [1.05, 0.79], [5.38, 0.72],
  ];
  const seedGeo = buildSeedStalkGeometry();
  const seedMesh = new THREE.InstancedMesh(seedGeo, bladeMat, seedStalkPolar.length);
  seedMesh.castShadow = true;

  seedStalkPolar.forEach(([a, rf], i) => {
    const pt = polarMeadow(a, rf);
    const by = sampleMossHeight(pt.x, pt.z) - 0.01;
    const s = 0.82 + seededRandom(i + 801) * 0.34;
    dummy.position.set(pt.x, by, pt.z);
    dummy.rotation.set(
      (seededRandom(i + 809) - 0.5) * 0.2,
      a + (seededRandom(i + 817) - 0.5) * 0.9,
      (seededRandom(i + 823) - 0.5) * 0.2
    );
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    seedMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(0xffffff);
    seedMesh.setColorAt(i, color);
  });
  seedMesh.instanceMatrix.needsUpdate = true;
  if (seedMesh.instanceColor) seedMesh.instanceColor.needsUpdate = true;
  group.add(seedMesh);
  disposables.push(seedGeo);

  // 2. Arched Fern Rosettes (7 clusters x 4 fronds)
  const fernCenters = [
    { ...polarMeadow(3.15, 0.76), s: 0.98 },
    { ...polarMeadow(2.38, 0.72), s: 0.92 },
    { ...polarMeadow(4.02, 0.78), s: 0.96 },
    { ...polarMeadow(5.78, 0.74), s: 0.95 },
    { ...polarMeadow(0.06, 0.78), s: 0.96 },
    { ...polarMeadow(0.96, 0.74), s: 0.88 },
    { ...polarMeadow(4.82, 0.7), s: 0.9 },
  ];

  const fernGeo = buildFernFrondGeometry();
  const fernMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
  });
  applyBreezeSway(fernMat, windUniforms, { minY: 0.02, maxY: 0.15, ampZ: 0.009 });
  const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernCenters.length * 4);
  fernMesh.castShadow = true;

  let fernIdx = 0;
  fernCenters.forEach((fc, fIdx) => {
    const baseYaw = seededRandom(fIdx + 613) * Math.PI * 2;
    const baseY = sampleMossHeight(fc.x, fc.z) - 0.012;
    for (let k = 0; k < 4; k++) {
      const fYaw = baseYaw + (k * Math.PI) / 2 + (seededRandom(fIdx * 5 + k) - 0.5) * 0.35;
      const tilt = 0.22 + seededRandom(fIdx * 7 + k) * 0.26;
      const s = fc.s * (0.82 + seededRandom(fIdx * 11 + k) * 0.35);

      dummy.position.set(fc.x, baseY, fc.z);
      dummy.rotation.set(tilt, fYaw, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      fernMesh.setMatrixAt(fernIdx, dummy.matrix);
      fernIdx++;
    }
  });
  fernMesh.instanceMatrix.needsUpdate = true;
  group.add(fernMesh);
  disposables.push(fernGeo, fernMat);

  // 3. Ground-hugging 3-Leaf Clover Clusters (22 clovers)
  const cloverPolar = [
    [2.85, 0.68], [2.98, 0.78], [2.68, 0.76], [2.25, 0.68],
    [1.82, 0.72], [1.48, 0.74], [1.05, 0.7], [0.18, 0.76],
    [-0.08, 0.72], [5.92, 0.68], [5.68, 0.78], [5.38, 0.68],
    [4.92, 0.76], [4.55, 0.68], [4.18, 0.74], [3.42, 0.72],
    [3.22, 0.82], [2.46, 0.58], [0.82, 0.62], [5.12, 0.6],
    [3.72, 0.64], [1.98, 0.6],
  ];
  const cloverSpots = cloverPolar.map(([a, rf]) => {
    const pt = polarMeadow(a, rf);
    return [pt.x, pt.z];
  });

  const leafGeo = buildCloverLeafGeometry();
  const leafMat = new THREE.MeshStandardMaterial({
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const cloverLeafMesh = new THREE.InstancedMesh(leafGeo, leafMat, cloverSpots.length * 3);

  const cloverStemGeo = new THREE.CylinderGeometry(0.0022, 0.0032, 1, 4);
  cloverStemGeo.translate(0, 0.5, 0);
  const cloverStemMat = new THREE.MeshStandardMaterial({ color: 0x5c6440, roughness: 0.9 });
  const cloverStemMesh = new THREE.InstancedMesh(cloverStemGeo, cloverStemMat, cloverSpots.length);

  const cloverPalette = [0x737a50, 0x899064, 0x676f48, 0xa5a486];
  let leafIdx = 0;

  cloverSpots.forEach(([cx, cz], i) => {
    const baseY = sampleMossHeight(cx, cz) - 0.009;
    const h = 0.016 + seededRandom(i + 41) * 0.016;
    const s = 0.78 + seededRandom(i + 47) * 0.52;
    const baseYaw = seededRandom(i + 53) * Math.PI * 2;

    dummy.position.set(cx, baseY, cz);
    dummy.rotation.set(0.06, baseYaw, 0.05);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    cloverStemMesh.setMatrixAt(i, dummy.matrix);

    const topY = baseY + h;
    for (let l = 0; l < 3; l++) {
      const lYaw = baseYaw + (l * Math.PI * 2) / 3 + (seededRandom(i * 5 + l) - 0.5) * 0.2;
      const leafScale = s * (0.86 + seededRandom(i * 7 + l) * 0.28);
      dummy.position.set(cx, topY, cz);
      dummy.rotation.set(0.08 + seededRandom(i * 3 + l) * 0.1, lYaw, 0);
      dummy.scale.setScalar(leafScale);
      dummy.updateMatrix();
      cloverLeafMesh.setMatrixAt(leafIdx, dummy.matrix);

      color.setHex(cloverPalette[(i + l) % cloverPalette.length]);
      cloverLeafMesh.setColorAt(leafIdx, color);
      leafIdx++;
    }
  });
  cloverStemMesh.instanceMatrix.needsUpdate = true;
  cloverLeafMesh.instanceMatrix.needsUpdate = true;
  if (cloverLeafMesh.instanceColor) cloverLeafMesh.instanceColor.needsUpdate = true;
  group.add(cloverStemMesh, cloverLeafMesh);
  disposables.push(leafGeo, leafMat, cloverStemGeo, cloverStemMat);

  // 4. Natural Wildflowers Across Outer Clusters (48 blooms across 5 distinct species)
  const flowerPolarSpecs = [
    // Cluster 1 — Far-left headland
    { type: "rose", a: 2.95, rf: 0.8, h: 0.17, s: 1.8, petal: 0xde9497, center: 0xf6ecd8 },
    { type: "rose", a: 3.08, rf: 0.73, h: 0.142, s: 1.56, petal: 0xecc2a5, center: 0xf6ecd8 },
    { type: "rose", a: 2.86, rf: 0.72, h: 0.118, s: 1.42, petal: 0xd08387, center: 0xe8d9ca },
    { type: "ivory", a: 3.16, rf: 0.83, h: 0.132, s: 1.54, petal: 0xf6ecd8, center: 0xe2bc5e },
    { type: "daisy", a: 2.74, rf: 0.8, h: 0.152, s: 1.66, petal: 0xe2bc5e, center: 0xc29848 },
    { type: "lavender", a: 3.01, rf: 0.62, h: 0.185, s: 1.62, petal: 0xa69bc9, center: 0xf6ecd8 },
    { type: "bell", a: 3.18, rf: 0.7, h: 0.155, s: 1.15, petal: 0xc5bddb, center: 0xf6ecd8 },

    // Cluster 2 — Front-left bay & edge
    { type: "lavender", a: 2.38, rf: 0.82, h: 0.205, s: 1.72, petal: 0xa69bc9, center: 0xf6ecd8 },
    { type: "lavender", a: 2.26, rf: 0.75, h: 0.172, s: 1.52, petal: 0xb7aed6, center: 0xe8d9ca },
    { type: "rose", a: 2.12, rf: 0.82, h: 0.158, s: 1.68, petal: 0xde9497, center: 0xf6ecd8 },
    { type: "rose", a: 2.02, rf: 0.72, h: 0.125, s: 1.44, petal: 0xe5b293, center: 0xf6ecd8 },
    { type: "ivory", a: 2.48, rf: 0.74, h: 0.135, s: 1.5, petal: 0xf6ecd8, center: 0xe2bc5e },

    // Cluster 3 — Front rim framing clearing
    { type: "daisy", a: 1.68, rf: 0.78, h: 0.162, s: 1.68, petal: 0xe2bc5e, center: 0xb88b3a },
    { type: "daisy", a: 1.55, rf: 0.72, h: 0.125, s: 1.46, petal: 0xeccb79, center: 0xc29848 },
    { type: "ivory", a: 1.4, rf: 0.8, h: 0.138, s: 1.52, petal: 0xf6ecd8, center: 0xe2bc5e },
    { type: "rose", a: 1.24, rf: 0.76, h: 0.148, s: 1.6, petal: 0xde9497, center: 0xf6ecd8 },
    { type: "lavender", a: 1.82, rf: 0.68, h: 0.178, s: 1.54, petal: 0x968ab8, center: 0xf6ecd8 },

    // Cluster 4 — Far-right headland & meadow flower bank
    { type: "rose", a: 0.04, rf: 0.82, h: 0.175, s: 1.98, petal: 0xe8959e, center: 0xe5b94c },
    { type: "rose", a: 0.16, rf: 0.76, h: 0.138, s: 1.72, petal: 0xf0bfa0, center: 0xf6ecd8 },
    { type: "daisy", a: -0.08, rf: 0.76, h: 0.165, s: 1.88, petal: 0xebd068, center: 0xd49b38 },
    { type: "daisy", a: 0.78, rf: 0.82, h: 0.155, s: 1.82, petal: 0xeccb79, center: 0xd49b38 },
    { type: "daisy", a: 0.9, rf: 0.76, h: 0.122, s: 1.62, petal: 0xebd068, center: 0xd49b38 },
    { type: "ivory", a: 0.24, rf: 0.85, h: 0.132, s: 1.68, petal: 0xfdf4e4, center: 0xe5b94c },
    { type: "ivory", a: -0.18, rf: 0.83, h: 0.118, s: 1.62, petal: 0xfdf4e4, center: 0xd99e3a },
    { type: "bell", a: 0.64, rf: 0.82, h: 0.152, s: 1.18, petal: 0xf6ecd8, center: 0xe5b94c },
    // Right meadow bank (previously water hollow -> now lush cosmos, yellow & lavender flowers)
    { type: "daisy", a: 0.34, rf: 0.62, h: 0.165, s: 1.92, petal: 0xebd068, center: 0xd49b38 },
    { type: "lavender", a: 0.48, rf: 0.68, h: 0.21, s: 1.84, petal: 0xb5a6db, center: 0xfdf4e4 },
    { type: "rose", a: 0.56, rf: 0.58, h: 0.145, s: 1.76, petal: 0xe8959e, center: 0xe5b94c },
    { type: "ivory", a: 0.22, rf: 0.58, h: 0.13, s: 1.68, petal: 0xfdf4e4, center: 0xe5b94c },

    // Cluster 5 — Back-right corner & ridge
    { type: "lavender", a: 5.72, rf: 0.8, h: 0.215, s: 1.88, petal: 0xb5a6db, center: 0xf6ecd8 },
    { type: "lavender", a: 5.58, rf: 0.74, h: 0.178, s: 1.68, petal: 0xb7aed6, center: 0xe8d9ca },
    { type: "lavender", a: 5.84, rf: 0.7, h: 0.148, s: 1.54, petal: 0xa293cb, center: 0xf6ecd8 },
    { type: "daisy", a: 5.42, rf: 0.82, h: 0.162, s: 1.82, petal: 0xebd068, center: 0xd49b38 },
    { type: "ivory", a: 5.65, rf: 0.62, h: 0.13, s: 1.62, petal: 0xfdf4e4, center: 0xe5b94c },
    { type: "rose", a: 5.95, rf: 0.64, h: 0.148, s: 1.72, petal: 0xf4c3c8, center: 0xf6ecd8 },

    // Cluster 6 — Back ridge
    { type: "daisy", a: 4.95, rf: 0.78, h: 0.165, s: 1.82, petal: 0xebd068, center: 0xd49b38 },
    { type: "ivory", a: 4.82, rf: 0.83, h: 0.134, s: 1.62, petal: 0xfdf4e4, center: 0xd99e3a },
    { type: "lavender", a: 5.1, rf: 0.72, h: 0.192, s: 1.72, petal: 0xb5a6db, center: 0xf6ecd8 },
    { type: "rose", a: 4.68, rf: 0.76, h: 0.15, s: 1.7, petal: 0xf0bfa0, center: 0xf6ecd8 },
    { type: "bell", a: 5.2, rf: 0.79, h: 0.164, s: 1.18, petal: 0xb7aed6, center: 0xf6ecd8 },

    // Cluster 7 — Back-left corner behind & beside tree
    { type: "lavender", a: 4.22, rf: 0.82, h: 0.215, s: 1.84, petal: 0xb5a6db, center: 0xf6ecd8 },
    { type: "lavender", a: 4.08, rf: 0.76, h: 0.176, s: 1.64, petal: 0xb7aed6, center: 0xe8d9ca },
    { type: "rose", a: 3.45, rf: 0.82, h: 0.168, s: 1.88, petal: 0xe8959e, center: 0xf6ecd8 },
    { type: "rose", a: 3.58, rf: 0.74, h: 0.135, s: 1.62, petal: 0xd8888f, center: 0xe8d9ca },
    { type: "ivory", a: 3.72, rf: 0.83, h: 0.14, s: 1.66, petal: 0xfdf4e4, center: 0xe5b94c },
    { type: "daisy", a: 3.88, rf: 0.78, h: 0.154, s: 1.74, petal: 0xeccb79, center: 0xd49b38 },
    { type: "bell", a: 3.64, rf: 0.65, h: 0.154, s: 1.14, petal: 0xebd0c8, center: 0xf6ecd8 },

    // Cluster 8 — Outer-mid bridge accents
    { type: "ivory", a: 2.6, rf: 0.6, h: 0.128, s: 1.6, petal: 0xfdf4e4, center: 0xe5b94c },
    { type: "daisy", a: 1.04, rf: 0.6, h: 0.142, s: 1.7, petal: 0xebd068, center: 0xd49b38 },
    { type: "rose", a: 5.26, rf: 0.64, h: 0.148, s: 1.7, petal: 0xe8959e, center: 0xf6ecd8 },
    { type: "lavender", a: 4.46, rf: 0.64, h: 0.178, s: 1.68, petal: 0xb5a6db, center: 0xf6ecd8 },
    { type: "ivory", a: -0.35, rf: 0.66, h: 0.124, s: 1.58, petal: 0xfdf4e4, center: 0xd99e3a },

    // Moss-lip cliff rim blooms tucked into draped overhanging moss ledges
    { type: "rose", a: 1.92, rf: 0.94, h: 0.052, s: 1.48, customY: -0.026, leanBias: 0.36, petal: 0xe8959e, center: 0xf6ecd8 },
    { type: "ivory", a: 1.85, rf: 0.93, h: 0.044, s: 1.32, customY: -0.022, leanBias: 0.32, petal: 0xfdf4e4, center: 0xe5b94c },
    { type: "rose", a: 1.78, rf: 0.94, h: 0.046, s: 1.38, customY: -0.025, leanBias: 0.38, petal: 0xf4c3c8, center: 0xf6ecd8 },
    { type: "rose", a: 0.42, rf: 0.94, h: 0.05, s: 1.42, customY: -0.024, leanBias: 0.34, petal: 0xf0bfa0, center: 0xf6ecd8 },
  ];

  const flowerSpecs = flowerPolarSpecs.map((fp) => {
    const pt = polarMeadow(fp.a, fp.rf);
    return { ...fp, x: pt.x, z: pt.z };
  });

  const stemGeo = buildCurvedStemGeometry();
  const stemMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
  });
  const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, flowerSpecs.length);
  stemMesh.castShadow = true;

  const centerGeo = new THREE.SphereGeometry(0.013, 8, 6);
  centerGeo.scale(1, 0.72, 1);
  const centerMat = new THREE.MeshStandardMaterial({
    roughness: 0.84,
    metalness: 0.0,
  });
  const centerMesh = new THREE.InstancedMesh(centerGeo, centerMat, flowerSpecs.length);

  const foliageGeo = buildFoliageLeafGeometry();
  const foliageMat = new THREE.MeshStandardMaterial({
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const foliageMesh = new THREE.InstancedMesh(foliageGeo, foliageMat, flowerSpecs.length * 3);
  const foliagePalette = [0x59623d, 0x6f774d, 0x848b5f];

  const roundSpecs = [];
  const daisySpecs = [];
  const lavenderSpecs = [];
  const bellSpecs = [];
  const tipLocal = new THREE.Vector3(0.017, 1.0, 0.02);

  let foliageIdx = 0;
  flowerSpecs.forEach((f, i) => {
    const baseY = f.customY !== undefined ? f.customY : sampleMossHeight(f.x, f.z) - 0.01;
    const yaw = seededRandom(i + 211) * Math.PI * 2;
    const leanX =
      (seededRandom(i + 223) - 0.5) * 0.24 +
      (f.type === "bell" ? 0.18 : 0) +
      (f.leanBias || 0);
    const leanZ = (seededRandom(i + 227) - 0.5) * 0.24;

    for (let fl = 0; fl < 3; fl++) {
      const flYaw = yaw + (fl * Math.PI * 2) / 3 + seededRandom(i + fl * 9) * 0.35;
      const flScale = 0.72 + seededRandom(i * 3 + fl) * 0.42;
      dummy.position.set(f.x, baseY + 0.008, f.z);
      dummy.rotation.set(0.14, flYaw, 0);
      dummy.scale.setScalar(flScale);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(foliageIdx, dummy.matrix);
      color.setHex(foliagePalette[(i + fl) % foliagePalette.length]);
      foliageMesh.setColorAt(foliageIdx, color);
      foliageIdx++;
    }

    dummy.position.set(f.x, baseY, f.z);
    dummy.rotation.set(leanX, yaw, leanZ);
    dummy.scale.set(1, f.h, 1);
    dummy.updateMatrix();
    stemMesh.setMatrixAt(i, dummy.matrix);

    const tipWorld = tipLocal.clone().applyMatrix4(dummy.matrix);
    const headPivot = new THREE.Object3D();
    headPivot.position.copy(tipWorld);
    headPivot.rotation.set(leanX * 1.4 + 0.16, yaw, leanZ * 1.4);
    headPivot.scale.setScalar(f.type === "bell" ? 0 : f.s);
    headPivot.updateMatrix();

    centerMesh.setMatrixAt(i, headPivot.matrix);
    color.setHex(f.center);
    centerMesh.setColorAt(i, color);

    headPivot.scale.setScalar(f.s);
    headPivot.updateMatrix();
    const headInfo = { matrix: headPivot.matrix.clone(), spec: f, index: i };

    if (f.type === "daisy") {
      daisySpecs.push(headInfo);
    } else if (f.type === "lavender") {
      lavenderSpecs.push(headInfo);
    } else if (f.type === "bell") {
      bellSpecs.push(headInfo);
    } else {
      roundSpecs.push(headInfo);
    }
  });

  const roundPetalCount = roundSpecs.reduce(
    (sum, item, idx) => sum + (item.spec.type === "ivory" && idx % 2 === 0 ? 4 : 5),
    0
  );
  const roundPetalGeo = buildRoundPetalGeometry({ tintTip: true });
  const petalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.45,
    side: THREE.DoubleSide,
  });
  const roundPetalMesh = new THREE.InstancedMesh(roundPetalGeo, petalMat, roundPetalCount);
  roundPetalMesh.castShadow = true;

  const animatedFlowerParts = [];
  const petalLocal = new THREE.Object3D();
  let rIdx = 0;
  roundSpecs.forEach((item, idx) => {
    const pCount = item.spec.type === "ivory" && idx % 2 === 0 ? 4 : 5;
    const partLocals = [];
    for (let p = 0; p < pCount; p++) {
      const pAngle = (p / pCount) * Math.PI * 2 + (seededRandom(item.index + p) - 0.5) * 0.16;
      const pTilt = -0.14 + (seededRandom(item.index * 7 + p) - 0.5) * 0.24;
      petalLocal.position.set(0, 0, 0);
      petalLocal.rotation.set(pTilt, pAngle, (seededRandom(item.index + p * 3) - 0.5) * 0.14);
      petalLocal.scale.set(1, 1, 0.88 + seededRandom(item.index * 11 + p) * 0.24);
      petalLocal.updateMatrix();

      const localMat = petalLocal.matrix.clone();
      partLocals.push({ mesh: roundPetalMesh, idx: rIdx, localMat });
      roundPetalMesh.setMatrixAt(
        rIdx,
        new THREE.Matrix4().multiplyMatrices(item.matrix, localMat)
      );
      color.setHex(item.spec.petal);
      roundPetalMesh.setColorAt(rIdx, color);
      rIdx++;
    }
    animatedFlowerParts[item.index] = partLocals;
  });

  const daisyPetalCount = daisySpecs.length * 9;
  const daisyPetalGeo = buildDaisyPetalGeometry();
  const daisyPetalMesh = new THREE.InstancedMesh(daisyPetalGeo, petalMat, daisyPetalCount);
  daisyPetalMesh.castShadow = true;

  let dIdx = 0;
  daisySpecs.forEach((item) => {
    const partLocals = [];
    for (let p = 0; p < 9; p++) {
      const pAngle = (p / 9) * Math.PI * 2 + (seededRandom(item.index + p) - 0.5) * 0.1;
      const pTilt = -0.06 + (seededRandom(item.index * 13 + p) - 0.5) * 0.18;
      petalLocal.position.set(0, 0, 0);
      petalLocal.rotation.set(pTilt, pAngle, 0);
      petalLocal.scale.set(1, 1, 0.86 + seededRandom(item.index * 5 + p) * 0.24);
      petalLocal.updateMatrix();

      const localMat = petalLocal.matrix.clone();
      partLocals.push({ mesh: daisyPetalMesh, idx: dIdx, localMat });
      daisyPetalMesh.setMatrixAt(
        dIdx,
        new THREE.Matrix4().multiplyMatrices(item.matrix, localMat)
      );
      color.setHex(item.spec.petal);
      daisyPetalMesh.setColorAt(dIdx, color);
      dIdx++;
    }
    animatedFlowerParts[item.index] = partLocals;
  });

  const lavenderFloretCount = lavenderSpecs.length * 11;
  const lavenderGeo = buildLavenderPetalGeometry();
  const lavenderFlatMat = new THREE.MeshStandardMaterial({
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.45,
    side: THREE.DoubleSide,
  });
  const lavenderMesh = new THREE.InstancedMesh(lavenderGeo, lavenderFlatMat, lavenderFloretCount);
  lavenderMesh.castShadow = true;

  let lIdx = 0;
  lavenderSpecs.forEach((item) => {
    const partLocals = [];
    for (let p = 0; p < 11; p++) {
      const tier = Math.floor(p / 2);
      const yOffset = -0.032 + tier * 0.0075;
      const pAngle = p * 2.15 + seededRandom(item.index + p) * 0.3;
      petalLocal.position.set(0, yOffset, 0);
      petalLocal.rotation.set(0.2 - tier * 0.04, pAngle, 0);
      const scaleMod = 1.0 - tier * 0.095;
      petalLocal.scale.set(scaleMod, scaleMod, scaleMod);
      petalLocal.updateMatrix();

      const localMat = petalLocal.matrix.clone();
      partLocals.push({ mesh: lavenderMesh, idx: lIdx, localMat });
      lavenderMesh.setMatrixAt(
        lIdx,
        new THREE.Matrix4().multiplyMatrices(item.matrix, localMat)
      );
      color.setHex(item.spec.petal);
      lavenderMesh.setColorAt(lIdx, color);
      lIdx++;
    }
    animatedFlowerParts[item.index] = partLocals;
  });

  // Nodding bellflower blossoms (2 drooping bells per arched stem)
  const bellGeo = buildBellflowerGeometry();
  const bellMesh = new THREE.InstancedMesh(bellGeo, petalMat, bellSpecs.length * 2);
  bellMesh.castShadow = true;
  let bIdx = 0;
  bellSpecs.forEach((item) => {
    const partLocals = [];
    for (let k = 0; k < 2; k++) {
      petalLocal.position.set((k - 0.5) * 0.016, -k * 0.018, 0.014 + k * 0.006);
      petalLocal.rotation.set(0.32 + k * 0.14, k * 1.1, 0);
      petalLocal.scale.setScalar(1.0 - k * 0.18);
      petalLocal.updateMatrix();

      const localMat = petalLocal.matrix.clone();
      partLocals.push({ mesh: bellMesh, idx: bIdx, localMat });
      bellMesh.setMatrixAt(
        bIdx,
        new THREE.Matrix4().multiplyMatrices(item.matrix, localMat)
      );
      color.setHex(item.spec.petal);
      bellMesh.setColorAt(bIdx, color);
      bIdx++;
    }
    animatedFlowerParts[item.index] = partLocals;
  });

  const flowerMeta = flowerSpecs.map((f, i) => ({
    x: f.x,
    baseY: f.customY !== undefined ? f.customY : sampleMossHeight(f.x, f.z) - 0.01,
    z: f.z,
    h: f.h,
    s: f.s,
    isBell: f.type === "bell",
    yaw: seededRandom(i + 211) * Math.PI * 2,
    leanX:
      (seededRandom(i + 223) - 0.5) * 0.24 +
      (f.type === "bell" ? 0.18 : 0) +
      (f.leanBias || 0),
    leanZ: (seededRandom(i + 227) - 0.5) * 0.24,
    phase: f.x * 4.2 + f.z * 3.3,
    parts: animatedFlowerParts[i] || [],
  }));

  const animStem = new THREE.Object3D();
  const animHead = new THREE.Object3D();
  const animTip = new THREE.Vector3();
  const animComposed = new THREE.Matrix4();

  function updateFlowers(elapsed, amp) {
    for (let i = 0; i < flowerMeta.length; i++) {
      const m = flowerMeta[i];
      const swayX =
        amp > 0 ? amp * Math.sin(elapsed * 0.94 + m.phase) * 0.028 : 0;
      const swayZ =
        amp > 0 ? amp * Math.cos(elapsed * 0.78 + m.phase * 1.25) * 0.022 : 0;

      animStem.position.set(m.x, m.baseY, m.z);
      animStem.rotation.set(m.leanX + swayX, m.yaw, m.leanZ + swayZ);
      animStem.scale.set(1, m.h, 1);
      animStem.updateMatrix();
      stemMesh.setMatrixAt(i, animStem.matrix);

      animTip.copy(tipLocal).applyMatrix4(animStem.matrix);
      animHead.position.copy(animTip);
      animHead.rotation.set(
        (m.leanX + swayX) * 1.4 + 0.16,
        m.yaw,
        (m.leanZ + swayZ) * 1.4
      );
      animHead.scale.setScalar(m.isBell ? 0 : m.s);
      animHead.updateMatrix();
      centerMesh.setMatrixAt(i, animHead.matrix);

      animHead.scale.setScalar(m.s);
      animHead.updateMatrix();
      for (let p = 0; p < m.parts.length; p++) {
        const part = m.parts[p];
        animComposed.multiplyMatrices(animHead.matrix, part.localMat);
        part.mesh.setMatrixAt(part.idx, animComposed);
      }
    }
    stemMesh.instanceMatrix.needsUpdate = true;
    centerMesh.instanceMatrix.needsUpdate = true;
    roundPetalMesh.instanceMatrix.needsUpdate = true;
    daisyPetalMesh.instanceMatrix.needsUpdate = true;
    lavenderMesh.instanceMatrix.needsUpdate = true;
    bellMesh.instanceMatrix.needsUpdate = true;
  }

  stemMesh.instanceMatrix.needsUpdate = true;
  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
  centerMesh.instanceMatrix.needsUpdate = true;
  if (centerMesh.instanceColor) centerMesh.instanceColor.needsUpdate = true;
  roundPetalMesh.instanceMatrix.needsUpdate = true;
  if (roundPetalMesh.instanceColor) roundPetalMesh.instanceColor.needsUpdate = true;
  daisyPetalMesh.instanceMatrix.needsUpdate = true;
  if (daisyPetalMesh.instanceColor) daisyPetalMesh.instanceColor.needsUpdate = true;
  lavenderMesh.instanceMatrix.needsUpdate = true;
  if (lavenderMesh.instanceColor) lavenderMesh.instanceColor.needsUpdate = true;
  bellMesh.instanceMatrix.needsUpdate = true;
  if (bellMesh.instanceColor) bellMesh.instanceColor.needsUpdate = true;

  group.add(
    stemMesh,
    foliageMesh,
    centerMesh,
    roundPetalMesh,
    daisyPetalMesh,
    lavenderMesh,
    bellMesh
  );
  disposables.push(
    stemGeo,
    stemMat,
    foliageGeo,
    foliageMat,
    centerGeo,
    centerMat,
    roundPetalGeo,
    daisyPetalGeo,
    lavenderGeo,
    bellGeo,
    petalMat,
    lavenderFlatMat
  );

  // 5. Moss-Covered Meadow Boulders & Rim Stones
  const stoneSpecs = [
    { ...polarMeadow(2.68, 0.78), sx: 0.092, sy: 0.048, sz: 0.072, tint: 0xf4f0e6 },
    { ...polarMeadow(2.78, 0.72), sx: 0.052, sy: 0.03, sz: 0.044, tint: 0xffffff },
    { ...polarMeadow(-0.08, 0.8), sx: 0.084, sy: 0.044, sz: 0.066, tint: 0xeee8dc },
    { ...polarMeadow(5.05, 0.76), sx: 0.068, sy: 0.036, sz: 0.054, tint: 0xffffff },
    { ...polarMeadow(4.92, 0.82), sx: 0.042, sy: 0.025, sz: 0.038, tint: 0xe6e0d2 },
    { ...polarMeadow(0.32, 0.76), sx: 0.054, sy: 0.028, sz: 0.044, tint: 0xf4f0e6 },
    { ...polarMeadow(0.74, 0.8), sx: 0.044, sy: 0.023, sz: 0.036, tint: 0xeee8dc },
    { ...polarMeadow(3.85, 0.78), sx: 0.058, sy: 0.031, sz: 0.048, tint: 0xffffff },
    { ...polarMeadow(3.22, 0.86), sx: 0.036, sy: 0.02, sz: 0.03, tint: 0xf4f0e6 },
    { ...polarMeadow(5.48, 0.74), sx: 0.032, sy: 0.018, sz: 0.026, tint: 0xeee8dc },
    { ...polarMeadow(1.88, 0.78), sx: 0.036, sy: 0.02, sz: 0.03, tint: 0xffffff },
    { ...polarMeadow(0.28, 0.86), sx: 0.038, sy: 0.021, sz: 0.032, tint: 0xf4f0e6 },
    { ...polarMeadow(2.15, 0.84), sx: 0.032, sy: 0.018, sz: 0.028, tint: 0xffffff },
    { ...polarMeadow(1.42, 0.8), sx: 0.034, sy: 0.019, sz: 0.028, tint: 0xeee8dc },
  ];

  const stoneGeo = buildMossStoneGeometry(0.58, 0xc3b9a3, 0x6f774d);
  const stoneMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: earthBump,
    bumpScale: 0.014,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.38,
  });
  const stoneMesh = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneSpecs.length);
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;

  stoneSpecs.forEach((st, i) => {
    const y = sampleMossHeight(st.x, st.z) - st.sy * 0.34;
    dummy.position.set(st.x, y, st.z);
    dummy.rotation.set(
      (seededRandom(i + 301) - 0.5) * 0.2,
      seededRandom(i + 307) * Math.PI * 2,
      (seededRandom(i + 311) - 0.5) * 0.2
    );
    dummy.scale.set(st.sx, st.sy, st.sz);
    dummy.updateMatrix();
    stoneMesh.setMatrixAt(i, dummy.matrix);

    color.setHex(st.tint);
    stoneMesh.setColorAt(i, color);
  });
  stoneMesh.instanceMatrix.needsUpdate = true;
  if (stoneMesh.instanceColor) stoneMesh.instanceColor.needsUpdate = true;
  group.add(stoneMesh);
  disposables.push(stoneGeo, stoneMat);

  return {
    group,
    stoneSpecs,
    fernCenters,
    flowerSpecs,
    update(elapsed) {
      updateFlowers(elapsed, 1.0);
    },
    reset() {
      updateFlowers(0, 0.0);
    },
  };
}

/**
 * Subtle floating earth pebbles hovering near the lower root system.
 */
function createSatellitePebbles(disposables) {
  const geo = buildMossStoneGeometry(0.32, 0xbcb099, 0x677046);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });
  disposables.push(geo, mat);

  const specs = [
    { pos: [-0.48, -0.52, 0.26], scale: [0.034, 0.024, 0.028], phase: 0.3 },
    { pos: [0.44, -0.56, -0.18], scale: [0.028, 0.02, 0.024], phase: 2.1 },
    { pos: [0.06, -0.84, 0.24], scale: [0.025, 0.019, 0.022], phase: 4.0 },
    { pos: [-0.18, -0.68, 0.34], scale: [0.021, 0.016, 0.019], phase: 1.4 },
    { pos: [0.32, -0.68, 0.22], scale: [0.019, 0.015, 0.018], phase: 5.2 },
    { pos: [-0.36, -0.78, 0.1], scale: [0.017, 0.014, 0.016], phase: 3.1 },
  ];

  return specs.map((spec) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...spec.pos);
    mesh.scale.set(...spec.scale);
    mesh.rotation.set(spec.phase * 0.3, spec.phase, spec.phase * 0.2);
    return { mesh, baseY: spec.pos[1], phase: spec.phase };
  });
}

/**
 * Soft baked radial ground-shadow plane beneath the levitating island.
 */
function createGroundShadow(disposables) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, "rgba(69, 74, 48, 0.14)");
  grad.addColorStop(0.55, "rgba(115, 122, 80, 0.06)");
  grad.addColorStop(1, "rgba(115, 122, 80, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  const geo = new THREE.PlaneGeometry(2.25, 2.25);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  disposables.push(geo, mat, texture);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(0, -1.06, 0);
  mesh.name = "FloatingShadow";
  return mesh;
}

/**
 * Assembles the enchanted Floating Moss Island sanctuary and preserves `avatarAnchor`
 * at `(0, sampleMossHeight(0, 0), 0)` for Milestone 3.
 */
export function createMossIsland() {
  const root = new THREE.Group();
  root.name = "FloatingMossIslandRoot";

  const disposables = [];
  const windUniforms = {
    uWindTime: { value: 0 },
    uWindAmp: { value: 0 },
  };

  const mossAlbedo = createMossAlbedoTexture();
  const mossRoughness = createMossRoughnessTexture();
  const rockAlbedo = createRockStrataTexture();
  const mossBump = createOrganicBumpTexture({ seed: 11, fineScale: 0.52 });
  const earthBump = createOrganicBumpTexture({ seed: 29, fineScale: 0.68 });
  const barkBump = createBarkBumpTexture();
  const contactAoTex = createContactAoTexture();
  disposables.push(
    mossAlbedo,
    mossRoughness,
    rockAlbedo,
    mossBump,
    earthBump,
    barkBump,
    contactAoTex
  );

  const islandGroup = new THREE.Group();
  islandGroup.name = "MossIslandBody";
  const INITIAL_YAW = 0.36;
  islandGroup.rotation.y = INITIAL_YAW;
  root.add(islandGroup);

  const tree = createSignatureTree(barkBump, mossBump, disposables);
  const fallenPetals = createFallenPetals(disposables);
  const soil = createSoilUnderside(rockAlbedo, earthBump, disposables);
  const roots = createHangingRoots(disposables);
  const mushrooms = createMiniatureMushrooms(disposables);
  const floraData = createBotanicalDetails(earthBump, windUniforms, disposables);
  const pebbles = createSatellitePebbles(disposables);
  const groundShadow = createGroundShadow(disposables);

  // Collect AO anchors for baked terrain crevice shading + ground contact AO decals
  const stoneAoAnchors = floraData.stoneSpecs.map((st) => ({
    x: st.x,
    z: st.z,
    radius: Math.max(st.sx, st.sz) * 1.45,
    strength: 0.55,
  }));
  const fernAoAnchors = floraData.fernCenters.map((fc) => ({
    x: fc.x,
    z: fc.z,
    radius: 0.11,
    strength: 0.48,
  }));
  const canopy = createMossCanopy(
    mossAlbedo,
    mossBump,
    mossRoughness,
    [...stoneAoAnchors, ...fernAoAnchors],
    disposables
  );

  const contactSpecs = [
    // Soft dappled shadow beneath the signature tree trunk & canopy overhang
    { x: -0.44, z: -0.18, sx: 0.54, sz: 0.48, rot: 0.3 },
    // Mushroom cluster AO
    { ...polarMeadow(2.91, 0.71), sx: 0.12, sz: 0.1 },
    { ...polarMeadow(3.31, 0.68), sx: 0.12, sz: 0.1 },
    { ...polarMeadow(0.21, 0.77), sx: 0.12, sz: 0.1 },
    { ...polarMeadow(5.98, 0.73), sx: 0.11, sz: 0.095 },
    // Stones & ferns contact AO
    ...floraData.stoneSpecs.map((st) => ({
      x: st.x,
      z: st.z,
      sx: st.sx * 2.75,
      sz: st.sz * 2.75,
    })),
    ...floraData.fernCenters.map((fc) => ({
      x: fc.x,
      z: fc.z,
      sx: 0.22 * fc.s,
      sz: 0.22 * fc.s,
    })),
    ...floraData.flowerSpecs.map((flower) => ({
      x: flower.x,
      z: flower.z,
      sx: 0.055,
      sz: 0.055,
    })),
  ];
  const contactShadows = createContactShadows(contactAoTex, contactSpecs, disposables);

  islandGroup.add(
    canopy,
    contactShadows,
    tree.group,
    fallenPetals,
    soil,
    roots,
    mushrooms,
    floraData.group
  );
  pebbles.forEach((p) => islandGroup.add(p.mesh));
  root.add(groundShadow);

  // Reserved anchor on the open central clearing for Milestone 3's 3D chibi avatar
  const avatarAnchor = new THREE.Group();
  avatarAnchor.name = "ChibiAvatarAnchor";
  avatarAnchor.position.set(0, sampleMossHeight(0, 0), 0);
  islandGroup.add(avatarAnchor);

  function update(elapsed) {
    islandGroup.rotation.set(0, INITIAL_YAW, 0);
    islandGroup.position.y = Math.sin(elapsed * 0.54) * 0.055;

    windUniforms.uWindTime.value = elapsed;
    windUniforms.uWindAmp.value = 1.0;

    tree.update(elapsed);
    floraData.update(elapsed);

    const shadowScale = 1.0 - islandGroup.position.y * 0.35;
    groundShadow.scale.set(shadowScale, shadowScale, 1);

    pebbles.forEach((p) => {
      p.mesh.position.y = p.baseY + Math.sin(elapsed * 0.95 + p.phase) * 0.026;
    });
  }

  function resetPose() {
    islandGroup.rotation.set(0, INITIAL_YAW, 0);
    islandGroup.position.set(0, 0, 0);
    windUniforms.uWindTime.value = 0;
    windUniforms.uWindAmp.value = 0;
    tree.reset();
    floraData.reset();
    groundShadow.scale.set(1, 1, 1);
    pebbles.forEach((p) => {
      p.mesh.position.y = p.baseY;
    });
  }

  function dispose() {
    disposables.forEach((item) => item?.dispose?.());
  }

  return {
    object: root,
    avatarAnchor,
    update,
    resetPose,
    dispose,
  };
}
