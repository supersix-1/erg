// The sky: a colour gradient from warm haze at the horizon to dusky blue overhead,
// with a soft glow and a bright disc where the sun is. It is drawn by a small GPU
// program ("shader") written in TSL, Three.js's way of writing shaders in JavaScript.
import * as THREE from 'three/webgpu';
import { color, dot, float, max, mix, normalize, positionWorldDirection, pow, smoothstep, uniform } from 'three/tsl';
import { DEG2RAD } from '../core/math.js';

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createSky(game) {
  const t = game.tuning.sky;
  const haze = game.tuning.atmosphere;

  // Uniforms are values the shader reads that we can change from JavaScript.
  const u = {
    zenith: uniform(new THREE.Color(t.zenithColor)),
    horizon: uniform(new THREE.Color(t.horizonColor)),
    haze: uniform(new THREE.Color(haze.hazeColor)),
    glow: uniform(new THREE.Color(t.glowColor)),
    sunColor: uniform(new THREE.Color(game.tuning.sun.color)),
    sunDir: uniform(new THREE.Vector3(0, 1, 0)),
    glowSize: uniform(t.glowSize),
    glowStrength: uniform(t.glowStrength),
    discCos: uniform(Math.cos(t.sunDiscSizeDeg * 0.5 * DEG2RAD)),
  };

  const dir = normalize(positionWorldDirection); // direction this sky pixel is looking
  const up = max(dir.y, 0.0);
  // Gradient: haze right at the horizon, horizon colour just above, zenith overhead.
  let sky = mix(u.horizon, u.zenith, pow(up, float(0.45)));
  sky = mix(u.haze, sky, smoothstep(0.0, 0.12, dir.y));
  // Glow: brighter the closer this pixel is to the sun's direction.
  const toSun = max(dot(dir, u.sunDir), 0.0);
  const wideGlow = pow(toSun, u.glowSize).mul(u.glowStrength);
  const tightGlow = pow(toSun, u.glowSize.mul(12)).mul(u.glowStrength).mul(1.5);
  sky = sky.add(u.glow.mul(wideGlow.add(tightGlow)));
  // The sun disc itself, with a slightly soft edge.
  const disc = smoothstep(u.discCos, u.discCos.add(0.00015), toSun);
  sky = sky.add(color(u.sunColor).mul(disc).mul(6.0));

  game.scene.backgroundNode = sky;

  function apply() {
    u.zenith.value.set(t.zenithColor);
    u.horizon.value.set(t.horizonColor);
    u.haze.value.set(haze.hazeColor);
    u.glow.value.set(t.glowColor);
    u.sunColor.value.set(game.tuning.sun.color);
    u.glowSize.value = t.glowSize;
    u.glowStrength.value = t.glowStrength;
    u.discCos.value = Math.cos(t.sunDiscSizeDeg * 0.5 * DEG2RAD);
  }
  game.events.on('tuning:changed', apply);

  return {
    name: 'sky',
    update() {
      u.sunDir.value.copy(game.sun.direction);
    },
  };
}
