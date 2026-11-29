// The list of systems that make up the game, in the order they run every frame.
// Each line is one self-contained part of the game living in its own folder.
//
// ORDER MATTERS: physics moves the world, then the vehicle reads the result, then
// the camera follows the vehicle, then everything that depends on the camera.
//
// Agents: you should rarely need to edit this file. Every planned system already
// has a slot. If you add one, add ONE line in the right place and say so in your
// task notes.
import { createAudio } from './audio/audio.js';
import { createCameraRig } from './camera/cameraRig.js';
import { createCinematicCam } from './camera/cinematicCam.js';
import { createOrbitCam } from './camera/orbitCam.js';
import { createCameraShake } from './camera/shake.js';
import { createFpsCounter } from './debug/fps.js';
import { createDebugPanel } from './debug/panel.js';
import { createSpray } from './fx/spray.js';
import { createInput } from './input/input.js';
import { createAtmosphere } from './render/atmosphere.js';
import { createLighting } from './render/lighting.js';
import { createPost } from './render/post.js';
import { createSky } from './render/sky.js';
import { createTerrain } from './terrain/terrain.js';
import { createUi } from './ui/ui.js';
import { createPhysicsStep } from './vehicle/physics.js';
import { createVehicle } from './vehicle/vehicle.js';

/** @type {((game: import('./types.js').Game) => import('./types.js').System)[]} */
export const SYSTEMS = [
  createInput, // game.input
  createPhysicsStep, // steps Rapier
  createTerrain, // game.terrain (needed by the vehicle)
  createVehicle, // game.vehicle
  createCameraRig, // moves game.camera
  createCinematicCam, // extra view: low by the tread (C cycles chase, cinematic, orbit)
  createOrbitCam, // extra view: drag to circle the vehicle
  createCameraShake, // landing shake and speed rumble, applied after the view
  createLighting, // game.sun
  createSky,
  createAtmosphere,
  createSpray,
  createAudio,
  createUi,
  createPost, // game.post
  createFpsCounter,
  createDebugPanel,
];
