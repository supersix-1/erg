// The sun and the soft sky light. One low, warm sun rakes across the dunes; a dim
// blue "fill" light from the sky keeps shadows from going black.
// Publishes game.sun = { direction, light } for the sky, shadows and sand sparkle.
import * as THREE from 'three/webgpu';
import { DEG2RAD } from '../core/math.js';

/**
 * Direction pointing from the ground toward the sun.
 * Azimuth is a compass bearing: 0 = -Z ("north"), 90 = +X ("east").
 */
export function sunDirection(elevationDeg, azimuthDeg, out = new THREE.Vector3()) {
  const el = elevationDeg * DEG2RAD;
  const az = azimuthDeg * DEG2RAD;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createLighting(game) {
  const t = game.tuning.sun;
  const direction = new THREE.Vector3();
  const light = new THREE.DirectionalLight(t.color, t.intensity);
  const fill = new THREE.HemisphereLight(t.skyFillColor, t.groundBounceColor, t.fillIntensity);
  game.scene.add(light, light.target, fill);
  game.sun = { direction, light };

  function apply() {
    sunDirection(t.elevationDeg, t.azimuthDeg, direction);
    light.color.set(t.color);
    light.intensity = t.intensity;
    fill.color.set(t.skyFillColor);
    fill.groundColor.set(t.groundBounceColor);
    fill.intensity = t.fillIntensity;
  }
  apply();
  game.events.on('tuning:changed', apply);

  return {
    name: 'lighting',
    update() {
      // Keep the sun light centred on the vehicle so shadows (task R2) follow it.
      const focus = game.vehicle ? game.vehicle.position : game.camera.position;
      light.target.position.copy(focus);
      light.position.copy(focus).addScaledVector(direction, 200);
    },
  };
}
