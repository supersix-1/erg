// What the skiff looks like. PLACEHOLDER: a few plain boxes (hull, cab, two treads,
// two skis) so there is something to look at. Task V2 makes the blocks move with the
// suspension; milestone M10 swaps in the detailed model.
// Local axes: -Z is forward, +X is right, +Y is up. The origin is the hull centre.
import * as THREE from 'three/webgpu';

/**
 * @param {{size: {width: number, height: number, length: number}}} def  One entry of tuning.vehicles
 * @returns {{object: THREE.Group, update: (state: import('../types.js').VehicleState, dt: number) => void}}
 *   `object` is the model's root (the vehicle system positions it). `update` is called
 *   once per drawn frame to animate the moving parts from the vehicle's state.
 */
export function createSkiffVisual(def) {
  const { width, height, length } = def.size;
  const group = new THREE.Group();
  group.name = 'skiff';

  const paint = new THREE.MeshStandardNodeMaterial({ color: '#cbb89a', roughness: 0.8 });
  const dark = new THREE.MeshStandardNodeMaterial({ color: '#3a3532', roughness: 0.9 });

  const box = (w, h, l, material, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  box(width * 0.8, height * 0.55, length, paint, 0, 0, 0); // hull slab
  box(width * 0.7, height * 0.5, length * 0.3, paint, 0, height * 0.5, -length * 0.22); // cab, toward the front
  box(width * 0.5, height * 0.35, length * 0.25, dark, 0, height * 0.45, length * 0.25); // cargo box
  for (const side of [-1, 1]) {
    box(0.5, 0.7, length * 0.6, dark, side * width * 0.5, -height * 0.45, length * 0.18); // tread
    box(0.45, 0.08, 1.6, dark, side * width * 0.42, -height * 0.75, -length * 0.5); // ski
  }
  return {
    object: group,
    update(_state, _dt) {
      // Nothing moves yet. Task V2 animates wheels, skis and hull from state.contacts.
    },
  };
}
