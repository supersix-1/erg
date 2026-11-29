// Builds the game and runs it. This file creates the shared `game` object (see the
// Game typedef in src/types.js), starts every system listed in src/systems.js, and
// drives the frame loop: read input -> physics ticks -> update -> draw.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import { createEvents } from './core/events.js';
import { createFixedClock } from './core/loop.js';
import { detectIsPhone, pickQuality } from './core/quality.js';
import { createSettings } from './core/settings.js';
import { createRenderer } from './render/renderer.js';
import { SYSTEMS } from './systems.js';
import { tuning } from './tuning.js';

const MAX_FRAME_DT = 0.1; // if a frame takes longer than this (tab was hidden), pretend it didn't

/**
 * @param {{canvas: HTMLCanvasElement, overlay: HTMLElement, params: URLSearchParams}} opts
 * @returns {Promise<import('./types.js').Game & {tick: Function, start: Function}>}
 */
export async function createGame({ canvas, overlay, params }) {
  const events = createEvents();
  const settings = createSettings(events);
  // ?quality=low in the URL wins, then the player's saved choice, then a guess from the device.
  const savedQuality = settings.get('quality') === 'auto' ? null : settings.get('quality');
  const quality = pickQuality({ requested: params.get('quality') ?? savedQuality, isPhone: detectIsPhone() });

  // Rapier (the physics engine) is written in WebAssembly and must be loaded before use.
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -tuning.world.gravity, z: 0 });

  const { renderer, backend, resize } = await createRenderer(canvas, quality, {
    forceWebGL: params.get('webgl') === '1',
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(tuning.camera.fov, 1, 0.1, 4000);

  /** @type {any} */
  const game = {
    tuning,
    settings,
    quality,
    events,
    canvas,
    overlay,
    params,
    renderer,
    backend,
    scene,
    camera,
    physics: { RAPIER, world },
    paused: false,
    debugView: null,
    time: { elapsed: 0, frame: 0 },
  };

  /** @type {import('./types.js').System[]} */
  const systems = SYSTEMS.map((create) => create(game));

  function onResize() {
    const size = resize();
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    events.emit('resize', size);
  }
  window.addEventListener('resize', onResize);
  onResize();

  events.on('action:pause', () => {
    game.paused = !game.paused;
    events.emit('game:paused', { paused: game.paused });
  });

  const clock = createFixedClock();

  /**
   * Advance the game by one drawn frame.
   * @param {number} dt Seconds since the previous frame.
   * @param {{render?: boolean}} [opts]
   */
  game.tick = (dt, { render = true } = {}) => {
    dt = Math.min(Math.max(dt, 0), MAX_FRAME_DT);
    for (const s of systems) s.frameStart?.(dt);
    let alpha = 1;
    if (game.paused) {
      dt = 0;
    } else {
      const { steps, alpha: a } = clock.advance(dt);
      alpha = a;
      for (let i = 0; i < steps; i++) {
        for (const s of systems) s.fixedUpdate?.(clock.step);
      }
      game.time.elapsed += dt;
    }
    for (const s of systems) s.update?.(dt, alpha);
    game.time.frame++;
    if (game.debugView) {
      // Test-only camera override (see src/debug/hooks.js): look at the vehicle from a fixed offset.
      camera.position.copy(game.vehicle.position).add(game.debugView);
      camera.lookAt(game.vehicle.position);
    }
    if (render) game.post.render();
  };

  game.start = () => {
    let last = performance.now();
    renderer.setAnimationLoop((now) => {
      const dt = (now - last) / 1000;
      last = now;
      game.tick(dt);
    });
  };

  return game;
}
