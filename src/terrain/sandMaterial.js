// The look of the sand surface. A "material" tells the renderer how a surface
// responds to light. This version colours the sand: paler on the high crests, warmer
// and darker in the low troughs, with steep faces leaning a little darker and warmer
// still. Task R1 adds ripples and sparkle on top of this.
//
// The colour is worked out by a small program on the graphics card (a "shader"),
// written in TSL, Three.js's way of writing shaders in JavaScript. The numbers it
// uses live in tuning.sand and are "uniforms": values we can change from JavaScript
// while the game runs, which is how the debug-panel sliders reach the shader.
import * as THREE from 'three/webgpu';
import { float, mix, normalWorldGeometry, positionWorld, saturate, smoothstep, uniform } from 'three/tsl';
import { DEG2RAD } from '../core/math.js';

/** @param {import('../types.js').Game} game */
export function createSandMaterial(game) {
  const t = game.tuning.sand;
  const u = {
    base: uniform(new THREE.Color(t.color)),
    crest: uniform(new THREE.Color(t.crestColor)),
    trough: uniform(new THREE.Color(t.troughColor)),
    steep: uniform(new THREE.Color(t.steepColor)),
    troughHeight: uniform(t.troughHeight),
    crestHeight: uniform(t.crestHeight),
    steepAmount: uniform(t.steepAmount),
    // The surface normal's Y is 1 on level sand and falls as the slope steepens, so a
    // slope angle becomes a pair of "normal Y" thresholds (cosine of the angle).
    flatY: uniform(Math.cos(t.steepStartDeg * DEG2RAD)),
    steepY: uniform(Math.cos(t.steepEndDeg * DEG2RAD)),
  };

  // 0 in the deepest troughs, 1 on the highest crests.
  const height01 = smoothstep(u.troughHeight, u.crestHeight, positionWorld.y);
  // Two steps through three colours: trough -> middle (first half), middle -> crest (second half).
  const lowHalf = mix(u.trough, u.base, saturate(height01.mul(2.0)));
  const byHeight = mix(lowHalf, u.crest, saturate(height01.mul(2.0).sub(1.0)));
  // 0 on level sand, 1 on faces steeper than steepEndDeg.
  const steepness = float(1.0).sub(smoothstep(u.steepY, u.flatY, normalWorldGeometry.y));

  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  material.colorNode = mix(byHeight, u.steep, steepness.mul(u.steepAmount));

  function apply() {
    u.base.value.set(t.color);
    u.crest.value.set(t.crestColor);
    u.trough.value.set(t.troughColor);
    u.steep.value.set(t.steepColor);
    u.troughHeight.value = t.troughHeight;
    u.crestHeight.value = t.crestHeight;
    u.steepAmount.value = t.steepAmount;
    u.flatY.value = Math.cos(t.steepStartDeg * DEG2RAD);
    u.steepY.value = Math.cos(t.steepEndDeg * DEG2RAD);
  }
  game.events.on('tuning:changed', apply);
  return material;
}
