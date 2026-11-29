// Touch-screen controls for phones.
//
// FIRST ROUGH VERSION: drag anywhere on the left half of the screen to steer, and
// press the two pedals on the right (GAS on the outside, BRAKE beside it).
// Task C5 finishes the job: analog pedals, slide/camera/pause buttons, fullscreen,
// landscape lock and tilt steering. See docs/SPEC.md ("Controls and camera").
import { approach } from '../core/math.js';
import './touch.css';
import { steerFromDrag } from './touchLayout.js';

/**
 * @param {import('../types.js').Game} game
 * @returns {import('./input.js').InputSource}
 */
export function createTouch(game) {
  const t = game.tuning.input;
  const root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `
    <div class="steer"><span class="steer-hint">drag to steer</span></div>
    <div class="ring" hidden></div>
    <div class="dot" hidden></div>
    <div class="pedal brake">Brake</div>
    <div class="pedal gas">Gas</div>
    <div class="reset">Reset</div>`;
  game.overlay.appendChild(root);
  const el = (name) => root.querySelector(`.${name}`);

  // Show the controls on touch devices (or with ?touch=1), and the moment a finger touches the screen.
  const isTouchDevice = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  let active = isTouchDevice || game.params.get('touch') === '1';
  root.hidden = !active;
  const activate = () => {
    active = true;
    root.hidden = false;
  };
  window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && activate(), true);
  window.addEventListener('touchstart', activate, { capture: true, passive: true }); // belt and braces for older browsers

  // Each control remembers which finger (pointer id) is on it, so two thumbs work at once.
  const steer = { id: null, startX: 0, value: 0 };
  const held = { gas: null, brake: null };
  const smooth = { throttle: 0, brake: 0 };

  // Keep following a finger even if it slides off the control it started on.
  const capture = (target, id) => {
    try {
      target.setPointerCapture(id);
    } catch {
      // Not a real finger (an automated test): nothing to capture.
    }
  };
  const place = (node, x, y) => {
    node.hidden = false;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
  };

  const steerZone = el('steer');
  steerZone.addEventListener('pointerdown', (e) => {
    if (steer.id !== null) return;
    steer.id = e.pointerId;
    steer.startX = e.clientX;
    steer.value = 0;
    capture(steerZone, e.pointerId);
    place(el('ring'), e.clientX, e.clientY);
    place(el('dot'), e.clientX, e.clientY);
  });
  steerZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== steer.id) return;
    const dx = e.clientX - steer.startX;
    steer.value = steerFromDrag(dx, t.touchSteerPixels, t.touchDeadZonePixels);
    const shown = Math.max(-t.touchSteerPixels, Math.min(t.touchSteerPixels, dx));
    el('dot').style.left = `${steer.startX + shown}px`;
  });
  const endSteer = (e) => {
    if (e.pointerId !== steer.id) return;
    steer.id = null;
    steer.value = 0;
    el('ring').hidden = true;
    el('dot').hidden = true;
  };
  steerZone.addEventListener('pointerup', endSteer);
  steerZone.addEventListener('pointercancel', endSteer);

  for (const name of ['gas', 'brake']) {
    const pedal = el(name);
    pedal.addEventListener('pointerdown', (e) => {
      held[name] = e.pointerId;
      capture(pedal, e.pointerId);
      pedal.classList.add('down');
    });
    const release = (e) => {
      if (e.pointerId !== held[name]) return;
      held[name] = null;
      pedal.classList.remove('down');
    };
    pedal.addEventListener('pointerup', release);
    pedal.addEventListener('pointercancel', release);
  }

  el('reset').addEventListener('pointerdown', () => game.events.emit('action:reset'));
  // Stop the long-press menu and text selection getting in the way of driving.
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    name: 'touch',
    read(dt) {
      if (!active) return null; // null = "this device has nothing to say right now"
      // Pedals are on/off for now, so ramp them like keyboard keys to keep driving smooth.
      const maxDelta = t.keyboardRamp > 0 ? dt / t.keyboardRamp : 1;
      smooth.throttle = approach(smooth.throttle, held.gas !== null ? 1 : 0, maxDelta);
      smooth.brake = approach(smooth.brake, held.brake !== null ? 1 : 0, maxDelta);
      return { throttle: smooth.throttle, brake: smooth.brake, steer: steer.value, handbrake: false };
    },
  };
}
