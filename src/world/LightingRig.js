import * as THREE from "three";

/**
 * Art-directed warm, diffused daylight rig tuned to the Cream / Olive / Sage palette.
 * Combines soft directional sunlight, warm atmospheric sanctuary bounce, and gentle shadows.
 */
export function createLightingRig({ enableShadows = true } = {}) {
  const group = new THREE.Group();
  group.name = "LightingRig";

  // Generous warm cream sky & rich olive-umber earth bounce
  const hemiLight = new THREE.HemisphereLight(0xf9f0dc, 0x565e38, 1.12);
  hemiLight.position.set(0, 4, 0);
  group.add(hemiLight);

  // Warm golden afternoon directional sunlight catching right cliff ledges, central meadow & crown
  const keyLight = new THREE.DirectionalLight(0xfff0d0, 1.5);
  keyLight.position.set(2.55, 4.05, 2.45);

  if (enableShadows) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 10.5;
    keyLight.shadow.camera.left = -1.35;
    keyLight.shadow.camera.right = 1.35;
    keyLight.shadow.camera.top = 1.35;
    keyLight.shadow.camera.bottom = -1.35;
    keyLight.shadow.bias = -0.00022;
    keyLight.shadow.normalBias = 0.01;
    keyLight.shadow.radius = 4.2;
  }
  group.add(keyLight);

  // Restrained warm-sand fill from front-left to preserve rich sculpted cliff shadows
  const fillLight = new THREE.DirectionalLight(0xf1e6ce, 0.34);
  fillLight.position.set(-2.4, 1.4, 2.2);
  group.add(fillLight);

  // Luminous cream rim light from back-left to halo sakura blossoms and moss blades
  const rimLight = new THREE.DirectionalLight(0xfff2dc, 0.92);
  rimLight.position.set(-2.5, 1.9, -2.6);
  group.add(rimLight);

  // Subtle warm under-bounce separating deep cliff strata from hanging roots
  const underFill = new THREE.DirectionalLight(0xe2d3bd, 0.44);
  underFill.position.set(0.4, -2.6, 1.9);
  group.add(underFill);

  // Gentle warm sunlight pool illuminating the central moss clearing
  const sanctuaryGlow = new THREE.PointLight(0xf8e7be, 0.44, 3.0, 2.0);
  sanctuaryGlow.position.set(-0.08, 0.72, 0.28);
  group.add(sanctuaryGlow);

  // Soft warm canopy glow filtered through cherry blossoms
  const canopyFilterLight = new THREE.PointLight(0xf6dfd6, 0.48, 2.5, 2.0);
  canopyFilterLight.position.set(-0.36, 0.68, -0.1);
  group.add(canopyFilterLight);

  return {
    group,
    dispose() {
      if (keyLight.shadow?.map) {
        keyLight.shadow.map.dispose();
      }
    },
  };
}
