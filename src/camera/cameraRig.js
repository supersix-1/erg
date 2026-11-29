// The camera manager. Decides which camera "mode" (chase, and later cinematic and orbit) is
// moving the camera, switches between them when the player presses the camera button, and
// then runs "effects" (such as landing shake) that nudge whatever the mode just did.
//
// A mode is a small object `{ update(dt) }` that places `game.camera`. Modes and effects add
// themselves with `game.cameraRig.register` and `game.cameraRig.addEffect`.
import { createChaseCamMode } from './chaseCam.js';

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createCameraRig(game) {
  /** @type {Map<string, {update: (dt: number) => void}>} */
  const modes = new Map();
  /** @type {((dt: number) => void)[]} */
  const effects = [];
  let current = '';

  /** @type {import('../types.js').CameraRig} */
  const rig = {
    register(name, mode) {
      if (modes.has(name)) throw new Error(`camera mode "${name}" is already registered`);
      modes.set(name, mode);
      if (!current) current = name; // the first one registered is shown first
    },
    next() {
      const names = [...modes.keys()];
      if (names.length === 0) return;
      current = names[(names.indexOf(current) + 1) % names.length];
      game.events.emit('camera:mode', { name: current });
    },
    get mode() {
      return current;
    },
    addEffect(effect) {
      effects.push(effect);
      return () => {
        const i = effects.indexOf(effect);
        if (i >= 0) effects.splice(i, 1);
      };
    },
  };
  game.cameraRig = rig;

  rig.register('chase', createChaseCamMode(game));
  game.events.on('action:camera', () => rig.next());

  return {
    name: 'camera',
    update(dt) {
      modes.get(current)?.update(dt);
      for (const effect of effects) effect(dt);
    },
  };
}
