// Distance haze: far dunes fade into a warm dusty colour, in layers, toward the horizon.
//
// This is a "fog node": a small program on the graphics card (a "shader", written in
// TSL, Three.js's way of writing shaders in JavaScript) that runs for every pixel of
// everything in the scene and blends the pixel toward the haze colour.
//
// How much it blends is worked out like real air: haze is thickest near the ground and
// thins out going up. For each pixel we add up the haze along the line of sight from
// the camera to that spot (the "optical depth"), and the more there is, the more the
// pixel turns into haze. A crest that pokes up has thinner air above it than the trough
// behind it, so it stays clearer at the same distance. That is what makes the far
// dunes separate into layers instead of fading evenly.
import { abs, cameraPosition, clamp, dot, exp, float, fog, length, max, positionWorld, pow, select, smoothstep, uniform } from 'three/tsl';
import * as THREE from 'three/webgpu';

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createAtmosphere(game) {
  const t = game.tuning.atmosphere;
  const sky = game.tuning.sky;

  // Uniforms are values the shader reads that we can change from JavaScript.
  const u = {
    haze: uniform(new THREE.Color(t.hazeColor)),
    glow: uniform(new THREE.Color(sky.glowColor)),
    sunDir: uniform(new THREE.Vector3(0, 1, 0)),
    glowSize: uniform(sky.glowSize),
    glowStrength: uniform(sky.glowStrength),
    start: uniform(t.hazeStart),
    end: uniform(t.hazeEnd),
    solidStart: uniform(t.hazeSolidStart),
    density: uniform(t.hazeDensity),
    falloff: uniform(t.hazeHeightFalloff),
    baseHeight: uniform(t.hazeBaseHeight),
    sunTint: uniform(t.hazeSunTint),
  };

  // The line of sight from the camera to the thing being drawn.
  const toPixel = positionWorld.sub(cameraPosition);
  const distance = length(toPixel);
  const direction = toPixel.div(max(distance, 0.001));

  // --- How much haze (0 = clear, 1 = solid) -----------------------------------------
  // Haze density at height h is `density * exp(-falloff * h)`. Adding that up along a
  // straight line from the camera (height hc) to the pixel (height hf) has a neat
  // closed form: pathLength * exp(-falloff * hc) * (1 - exp(-a)) / a, with
  // a = falloff * (hf - hc). When a is tiny the fraction is 1 (flat line of sight), and
  // dividing by it would be 0/0, so that case is handled separately.
  const hc = max(cameraPosition.y.sub(u.baseHeight), -40.0);
  const hf = positionWorld.y.sub(u.baseHeight);
  const a = clamp(u.falloff.mul(hf.sub(hc)), -12.0, 12.0);
  const average = select(abs(a).lessThan(0.001), float(1.0), float(1.0).sub(exp(a.negate())).div(a));
  const pathLength = max(distance.sub(u.start), 0.0); // no haze before hazeStart
  const opticalDepth = u.density.mul(pathLength).mul(exp(u.falloff.mul(hc).negate())).mul(average);
  const clear = exp(opticalDepth.negate()); // fraction of the pixel's own colour that gets through
  // Whatever the height, far enough away must be solid haze, so the edge of the world never shows.
  const solid = smoothstep(u.solidStart, u.end, distance);
  const amount = float(1.0).sub(clear.mul(float(1.0).sub(solid)));

  // --- What colour the haze is ------------------------------------------------------
  // The haze colour, plus the same sun glow the sky paints (see sky.js), so that looking
  // toward the sun the haze brightens and the horizon still joins the sky invisibly.
  const toSun = max(dot(direction, u.sunDir), 0.0);
  const wideGlow = pow(toSun, u.glowSize).mul(u.glowStrength);
  const tightGlow = pow(toSun, u.glowSize.mul(12)).mul(u.glowStrength).mul(1.5);
  const hazeColor = u.haze.add(u.glow.mul(wideGlow.add(tightGlow)).mul(u.sunTint));

  game.scene.fog = null; // the plain built-in fog is replaced by the node below
  game.scene.fogNode = fog(hazeColor, amount);

  function apply() {
    u.haze.value.set(t.hazeColor);
    u.glow.value.set(sky.glowColor);
    u.glowSize.value = sky.glowSize;
    u.glowStrength.value = sky.glowStrength;
    u.start.value = t.hazeStart;
    u.end.value = t.hazeEnd;
    u.solidStart.value = t.hazeSolidStart;
    u.density.value = t.hazeDensity;
    u.falloff.value = t.hazeHeightFalloff;
    u.baseHeight.value = t.hazeBaseHeight;
    u.sunTint.value = t.hazeSunTint;
  }
  game.events.on('tuning:changed', apply);

  return {
    name: 'atmosphere',
    update() {
      u.sunDir.value.copy(game.sun.direction);
    },
    dispose() {
      game.scene.fogNode = null;
    },
  };
}
