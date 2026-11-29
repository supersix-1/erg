import { describe, expect, it } from 'vitest';
import {
  ROOT_SIZE,
  buildCellData,
  buildCellIndex,
  cellIndexCount,
  cellKey,
  cellVertexCount,
  createCellTracker,
  distanceToCell,
  maxLevelFor,
  selectCells,
  selectCellsInto,
} from '../../src/terrain/chunks.js';
import { createRng } from '../../src/core/rng.js';
import { createHeightfield } from '../../src/terrain/heightfield.js';
import { tuning } from '../../src/tuning.js';

const t = tuning.terrain;
const options = { minCell: t.minCell, splitFactor: t.splitFactor, viewDistance: t.viewDistance };

// A spread of vehicle positions: the origin, exact grid corners, cell centres, and scattered points.
const positions = [
  [0, 0],
  [16, 16],
  [512, 512],
  [-1024, 2048],
  [0.001, -0.001],
  [8, 8],
  [1500.5, -2300.25],
  [-77777.3, 54321.9],
];
const rng = createRng(7);
for (let i = 0; i < 12; i++) positions.push([(rng() - 0.5) * 6000, (rng() - 0.5) * 6000]);

/** Which root squares (side ROOT_SIZE) are close enough to be in view, found the slow obvious way. */
function rootsInView(x, z, view) {
  const roots = [];
  const i0 = Math.floor(x / ROOT_SIZE);
  const j0 = Math.floor(z / ROOT_SIZE);
  const reach = Math.ceil(view / ROOT_SIZE) + 1;
  for (let j = j0 - reach; j <= j0 + reach; j++) {
    for (let i = i0 - reach; i <= i0 + reach; i++) {
      const cell = { x: i * ROOT_SIZE, z: j * ROOT_SIZE, size: ROOT_SIZE };
      if (distanceToCell(x, z, cell) < view) roots.push(cell);
    }
  }
  return roots;
}

const contains = (c, x, z) => x >= c.x && x < c.x + c.size && z >= c.z && z < c.z + c.size;

describe('selectCells', () => {
  it('tiles the whole view area with no gaps and no overlaps', () => {
    for (const [x, z] of positions) {
      const cells = selectCells(x, z, options);
      const roots = rootsInView(x, z, options.viewDistance);

      // Areas add up to exactly the area of the roots that are in view.
      const area = cells.reduce((sum, c) => sum + c.size * c.size, 0);
      expect(area).toBe(roots.length * ROOT_SIZE * ROOT_SIZE);

      // No two squares intersect (squares that only touch along an edge are fine).
      let overlaps = 0;
      for (let a = 0; a < cells.length; a++) {
        for (let b = a + 1; b < cells.length; b++) {
          const p = cells[a];
          const q = cells[b];
          if (p.x < q.x + q.size && q.x < p.x + p.size && p.z < q.z + q.size && q.z < p.z + p.size) overlaps++;
        }
      }
      expect(overlaps).toBe(0);

      // Every spot inside the view area is covered by exactly one square, nothing outside it is.
      let wrong = 0;
      for (let i = 0; i < 300; i++) {
        const px = x + (rng() - 0.5) * 2 * (options.viewDistance + 1100);
        const pz = z + (rng() - 0.5) * 2 * (options.viewDistance + 1100);
        const inView = roots.some((r) => contains(r, px, pz));
        if (cells.filter((c) => contains(c, px, pz)).length !== (inView ? 1 : 0)) wrong++;
      }
      expect(wrong).toBe(0);
    }
  });

  it('covers at least as far as the view distance in every direction', () => {
    const [x, z] = [123.4, -567.8];
    const cells = selectCells(x, z, options);
    for (let a = 0; a < 360; a += 5) {
      const px = x + Math.cos((a * Math.PI) / 180) * (options.viewDistance - 1);
      const pz = z + Math.sin((a * Math.PI) / 180) * (options.viewDistance - 1);
      expect(cells.some((c) => contains(c, px, pz))).toBe(true);
    }
  });

  it('puts the smallest square under the vehicle', () => {
    for (const [x, z] of positions) {
      const under = selectCells(x, z, options).filter((c) => contains(c, x, z));
      expect(under.length).toBe(1);
      expect(under[0].size).toBe(options.minCell);
    }
  });

  it('gets coarser with distance, following the splitting rule exactly', () => {
    for (const [x, z] of positions) {
      for (const c of selectCells(x, z, options)) {
        const d = distanceToCell(x, z, c);
        // A square bigger than the minimum was NOT split, so the vehicle is not close to it.
        if (c.size > options.minCell) expect(d).toBeGreaterThanOrEqual(options.splitFactor * c.size);
        // Its parent WAS split, so the vehicle is close to the parent.
        if (c.level > 0) {
          const parent = { x: Math.floor(c.ix / 2) * c.size * 2, z: Math.floor(c.iz / 2) * c.size * 2, size: c.size * 2 };
          expect(distanceToCell(x, z, parent)).toBeLessThan(options.splitFactor * parent.size);
        }
      }
    }
  });

  it('keeps every square on the fixed world grid, so squares do not shift as the vehicle moves', () => {
    for (const [x, z] of positions) {
      for (const c of selectCells(x, z, options)) {
        expect(Math.abs(c.x % c.size)).toBe(0);
        expect(Math.abs(c.z % c.size)).toBe(0);
        expect(c.size).toBe(ROOT_SIZE / 2 ** c.level);
        expect(c.key).toBe(cellKey(c.level, c.ix, c.iz));
      }
    }
  });

  it('never needs more than 400 squares', () => {
    let most = 0;
    for (let i = 0; i < 600; i++) {
      const x = (i * 137.31) % 4000;
      const z = (i * 71.77) % 4000;
      most = Math.max(most, selectCells(x, z, options).length);
    }
    expect(most).toBeLessThanOrEqual(400);
    expect(most).toBeGreaterThan(50); // and it really is building a view, not nothing
  });

  it('changes only a few squares when the vehicle moves 1 m', () => {
    const added = [];
    for (let i = 0; i < 400; i++) {
      const x = (i * 137.31) % 3000 - 1500;
      const z = (i * 71.77) % 3000 - 1500;
      const before = new Set(selectCells(x, z, options).map((c) => c.key));
      const after = selectCells(x + 1, z, options);
      added.push(after.filter((c) => !before.has(c.key)).length);
    }
    added.sort((a, b) => a - b);
    expect(added[Math.floor(added.length * 0.5)]).toBeLessThanOrEqual(1); // usually nothing changes
    expect(added[Math.floor(added.length * 0.95)]).toBeLessThanOrEqual(8);
    expect(added[added.length - 1]).toBeLessThanOrEqual(16); // at worst a few squares split or merge together
  });

  it('is a pure function of its inputs and reuses the objects it is given', () => {
    const a = selectCells(10, 20, options).map((c) => c.key);
    const b = selectCells(10, 20, options).map((c) => c.key);
    expect(a).toEqual(b);
    const buffer = [];
    const n1 = selectCellsInto(10, 20, options, buffer);
    const first = buffer[0];
    const n2 = selectCellsInto(10.2, 20, options, buffer);
    expect(buffer[0]).toBe(first); // same object, refilled
    expect(n1).toBe(n2);
  });

  it('obeys minCell and splitFactor from the tuning file', () => {
    const coarse = selectCells(0, 0, { ...options, minCell: 64 });
    expect(Math.min(...coarse.map((c) => c.size))).toBe(64);
    expect(selectCells(0, 0, { ...options, splitFactor: 3 }).length).toBeGreaterThan(selectCells(0, 0, options).length);
    expect(maxLevelFor(1024, 16)).toBe(6);
    expect(maxLevelFor(1024, 1024)).toBe(0);
    expect(maxLevelFor(1024, 0.0001)).toBe(7); // capped by what the cell key can hold
  });
});

describe('buildCellData', () => {
  const field = createHeightfield(1, t);
  const verts = t.cellVerts;
  const cell = { x: 160, z: -96, size: 32 };

  it('gives every vertex the exact height heightAt gives at that point', () => {
    const data = buildCellData(field.heightAt, cell, verts);
    const step = cell.size / (verts - 1);
    for (let iz = 0; iz < verts; iz++) {
      for (let ix = 0; ix < verts; ix++) {
        const v = (iz * verts + ix) * 3;
        expect(data.position[v]).toBeCloseTo(ix * step, 5); // measured from the cell's corner
        expect(data.position[v + 2]).toBeCloseTo(iz * step, 5);
        expect(data.position[v + 1]).toBe(Math.fround(field.heightAt(cell.x + ix * step, cell.z + iz * step)));
      }
    }
  });

  it('only asks heightAt for heights (it works with any height function)', () => {
    const calls = [];
    buildCellData((x, z) => (calls.push([x, z]), x * 0.1), cell, verts);
    expect(calls.length).toBe((verts + 2) * (verts + 2)); // the grid plus one extra ring for normals
  });

  it('makes unit-length normals that point up and agree with the real slope', () => {
    const steep = (x, z) => Math.sin(x * 0.2) * 3 + z * 0.05;
    for (const heightAt of [field.heightAt, steep]) {
      const data = buildCellData(heightAt, cell, verts);
      for (let i = 0; i < cellVertexCount(verts); i++) {
        const nx = data.normal[i * 3];
        const ny = data.normal[i * 3 + 1];
        const nz = data.normal[i * 3 + 2];
        expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 5);
        expect(ny).toBeGreaterThan(0);
      }
    }
    // Compare with the slope worked out from the formula at one vertex.
    const data = buildCellData(steep, cell, verts);
    const step = cell.size / (verts - 1);
    const ix = 10;
    const iz = 7;
    const x = cell.x + ix * step;
    const z = cell.z + iz * step;
    const slopeX = (steep(x + 1e-3, z) - steep(x - 1e-3, z)) / 2e-3;
    const slopeZ = (steep(x, z + 1e-3) - steep(x, z - 1e-3)) / 2e-3;
    const length = Math.hypot(slopeX, 1, slopeZ);
    const v = (iz * verts + ix) * 3;
    expect(data.normal[v]).toBeCloseTo(-slopeX / length, 1);
    expect(data.normal[v + 1]).toBeCloseTo(1 / length, 1);
    expect(data.normal[v + 2]).toBeCloseTo(-slopeZ / length, 1);
  });

  it('gives neighbouring same-size squares identical points and normals along their shared edge (no seam)', () => {
    const left = buildCellData(field.heightAt, { x: 0, z: 0, size: 32 }, verts);
    const right = buildCellData(field.heightAt, { x: 32, z: 0, size: 32 }, verts);
    for (let iz = 0; iz < verts; iz++) {
      const a = (iz * verts + (verts - 1)) * 3;
      const b = iz * verts * 3;
      expect(left.position[a + 1]).toBe(right.position[b + 1]);
      for (let k = 0; k < 3; k++) expect(left.normal[a + k]).toBe(right.normal[b + k]);
    }
  });

  it('has valid triangles: the top faces up, the skirt faces away from the square, none are flat slivers', () => {
    const size = 32;
    const depth = 0.7;
    const data = buildCellData(field.heightAt, { x: 0, z: 0, size }, verts, { skirtDepth: depth });
    const { position, index } = data;
    expect(index.length).toBe(cellIndexCount(verts));
    const grid = verts * verts;
    const gridTriangles = (verts - 1) * (verts - 1) * 2;
    for (let tri = 0; tri < index.length / 3; tri++) {
      const [a, b, c] = [index[tri * 3], index[tri * 3 + 1], index[tri * 3 + 2]];
      for (const i of [a, b, c]) expect(i).toBeLessThan(cellVertexCount(verts));
      const p = (i) => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]];
      const [pa, pb, pc] = [p(a), p(b), p(c)];
      const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
      const e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      expect(Math.hypot(...n)).toBeGreaterThan(1e-6);
      if (tri < gridTriangles) {
        expect(n[1]).toBeGreaterThan(0); // counter-clockwise from above = front face up
      } else {
        // Outward = away from the middle of the square, sideways.
        const mid = [(pa[0] + pb[0] + pc[0]) / 3 - size / 2, (pa[2] + pb[2] + pc[2]) / 3 - size / 2];
        expect(n[0] * mid[0] + n[2] * mid[1]).toBeGreaterThan(0);
        expect(a >= grid || b >= grid || c >= grid).toBe(true); // it really does use skirt vertices
      }
    }
  });

  it('hangs the skirt straight down from the edge, with the edge normal', () => {
    const depth = 0.5;
    const data = buildCellData(field.heightAt, cell, verts, { skirtDepth: depth });
    const { position, normal, index } = data;
    const grid = verts * verts;
    const side = (verts - 1) * (verts - 1) * 6;
    // Each skirt triangle joins a top-edge vertex to the skirt vertex directly below it.
    for (let n = side; n < index.length; n++) {
      const i = index[n];
      if (i < grid) continue;
      const low = i * 3;
      // find a top vertex with the same x,z
      let found = false;
      for (let k = 0; k < grid && !found; k++) {
        if (position[k * 3] === position[low] && position[k * 3 + 2] === position[low + 2]) {
          expect(position[low + 1]).toBeCloseTo(position[k * 3 + 1] - depth, 5);
          expect(normal[low]).toBe(normal[k * 3]);
          found = true;
        }
      }
      expect(found).toBe(true);
    }
  });

  it('hides the crack between a big square and a small neighbour with its skirt', () => {
    // A 32 m square next to a 16 m square, on the real dunes: where the two edges disagree about the
    // height, the skirt hanging from the higher edge must reach down to the lower one.
    const depthFraction = t.skirtDepth;
    const big = { x: 0, z: 0, size: 32 };
    const small = { x: 32, z: 0, size: 16 };
    const bigData = buildCellData(field.heightAt, big, verts, { skirtDepth: big.size * depthFraction });
    const smallData = buildCellData(field.heightAt, small, verts, { skirtDepth: small.size * depthFraction });
    // Height along the shared edge (x = 32) seen from the big square: straight lines between its points.
    const bigStep = big.size / (verts - 1);
    const bigEdge = (zz) => {
      const f = zz / bigStep;
      const i = Math.min(Math.floor(f), verts - 2);
      const a = bigData.position[(i * verts + (verts - 1)) * 3 + 1];
      const b = bigData.position[((i + 1) * verts + (verts - 1)) * 3 + 1];
      return a + (b - a) * (f - i);
    };
    for (let iz = 0; iz < verts; iz++) {
      const zz = iz * (small.size / (verts - 1));
      const smallHeight = smallData.position[(iz * verts) * 3 + 1];
      const bigHeight = bigEdge(zz);
      const gap = Math.abs(smallHeight - bigHeight);
      const skirtOfHigherEdge = smallHeight > bigHeight ? smallData.skirtDepth : bigData.skirtDepth;
      expect(gap).toBeLessThanOrEqual(skirtOfHigherEdge);
    }
  });

  it('reuses the arrays it is given instead of allocating new ones', () => {
    const first = buildCellData(field.heightAt, cell, verts);
    const position = first.position;
    const normal = first.normal;
    const index = first.index;
    const heights = first.heights;
    const second = buildCellData(field.heightAt, { x: 0, z: 0, size: 64 }, verts, { out: first });
    expect(second).toBe(first);
    expect(second.position).toBe(position);
    expect(second.normal).toBe(normal);
    expect(second.index).toBe(index);
    expect(second.heights).toBe(heights);
    const fresh = buildCellData(field.heightAt, { x: 0, z: 0, size: 64 }, verts);
    expect(Array.from(second.position)).toEqual(Array.from(fresh.position));
    expect(Array.from(second.normal)).toEqual(Array.from(fresh.normal));
  });

  it('reports the height range so the mesh can get a correct bounding sphere', () => {
    const data = buildCellData(field.heightAt, cell, verts);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < verts * verts; i++) {
      lo = Math.min(lo, data.position[i * 3 + 1]);
      hi = Math.max(hi, data.position[i * 3 + 1]);
    }
    expect(data.minY).toBe(lo);
    expect(data.maxY).toBe(hi);
  });

  it('builds the same triangle list for every square of the same detail', () => {
    expect(Array.from(buildCellIndex(verts))).toEqual(Array.from(buildCellIndex(verts)));
    expect(buildCellIndex(verts).length).toBe(cellIndexCount(verts));
  });
});

// A stand-in for terrain.js: it builds what the tracker asks for, a few squares per step, and we
// look at what ends up on screen.
describe('createCellTracker', () => {
  const fake = { payload: null };

  /** Run the tracker for one frame: choose, build up to `builds` squares, resolve. */
  function step(tracker, selected, x, z, builds, shownKeys) {
    const count = selectCellsInto(x, z, options, selected);
    tracker.setDesired(selected, count);
    for (let i = 0; i < builds; i++) {
      const work = tracker.nextToBuild(x, z);
      if (!work) break;
      tracker.markBuilt(work.cell, fake);
    }
    tracker.resolve(
      (e) => shownKeys.add(e.key),
      (e) => shownKeys.delete(e.key),
    );
    return count;
  }

  /** How many shown squares contain this point (looks at each level's one possible square). */
  function shownCovering(tracker, px, pz) {
    let n = 0;
    for (let level = 0; level <= 6; level++) {
      const size = ROOT_SIZE / 2 ** level;
      const e = tracker.cells.get(cellKey(level, Math.floor(px / size), Math.floor(pz / size)));
      if (e && e.shown) n++;
    }
    return n;
  }

  /** Is this point inside one of the wanted squares? (`keys` holds the wanted squares' keys.) */
  function wanted(keys, px, pz) {
    for (let level = 0; level <= 6; level++) {
      const size = ROOT_SIZE / 2 ** level;
      if (keys.has(cellKey(level, Math.floor(px / size), Math.floor(pz / size)))) return true;
    }
    return false;
  }

  it('never leaves a hole and never draws two squares on top of each other, however slowly it builds', () => {
    for (const seed of [1, 2, 3]) {
      const random = createRng(seed);
      const tracker = createCellTracker();
      const selected = [];
      const shown = new Set();
      // Start with the whole view built (what the loading screen does).
      let x = 0;
      let z = 0;
      step(tracker, selected, x, z, 1e9, shown);
      expect(tracker.pending).toBe(0);

      // Ground points scattered along the path the vehicle will take, fixed in the world.
      const points = [];
      for (let i = 0; i < 700; i++) points.push([(random() - 0.5) * 1800 + 400, (random() - 0.5) * 1800 + 400]);
      const wasCovered = points.map(([px, pz]) => shownCovering(tracker, px, pz) === 1);

      let heading = 0.7;
      let doubled = 0;
      let holes = 0;
      for (let frame = 0; frame < 400; frame++) {
        heading += (random() - 0.5) * 0.3;
        x += Math.cos(heading) * 2.5; // 25 m/s at 10 frames per second
        z += Math.sin(heading) * 2.5;
        // Often build nothing, sometimes a lot: transitions stay half-finished for many frames.
        const builds = random() < 0.4 ? 0 : Math.floor(random() * 4);
        const count = step(tracker, selected, x, z, builds, shown);
        const wantedKeys = new Set();
        for (let i = 0; i < count; i++) wantedKeys.add(selected[i].key);
        for (let p = 0; p < points.length; p++) {
          const [px, pz] = points[p];
          const n = shownCovering(tracker, px, pz);
          if (n > 1) doubled++; // two squares on the same ground
          // Ground that was on screen and is still wanted must stay on screen: no hole opens.
          if (wasCovered[p] && n !== 1 && wanted(wantedKeys, px, pz)) holes++;
          wasCovered[p] = n === 1;
        }
      }
      expect(doubled).toBe(0);
      expect(holes).toBe(0);

      // Given time to finish, exactly the wanted squares are on screen and nothing is leaked.
      const count = step(tracker, selected, x, z, 1e9, shown);
      expect(tracker.pending).toBe(0);
      expect([...shown].sort()).toEqual(selected.slice(0, count).map((c) => c.key).sort());
      expect(tracker.cells.size).toBe(count);
    }
  });

  it('keeps showing the big square until all four of its replacements are built', () => {
    const tracker = createCellTracker();
    const selected = [];
    const shown = new Set();
    step(tracker, selected, 0, 0, 1e9, shown);
    // Drive 70 m: some 32 m squares must now split into 16 m squares.
    const count = step(tracker, selected, 70, 0, 0, shown);
    const before = new Set(shown);
    let badSpots = 0;
    expect(tracker.pending).toBeGreaterThan(0);
    // Build the wanted squares one at a time; the picture may only change in whole groups.
    for (let guard = 0; guard < 200; guard++) {
      const work = tracker.nextToBuild(70, 0);
      if (!work) break;
      tracker.markBuilt(work.cell, fake);
      tracker.resolve(
        (e) => shown.add(e.key),
        (e) => shown.delete(e.key),
      );
      for (let p = 0; p < 200; p++) {
        const px = 70 + ((p * 37) % 400) - 200;
        const pz = ((p * 53) % 400) - 200;
        if (shownCovering(tracker, px, pz) !== 1) badSpots++;
      }
    }
    expect(badSpots).toBe(0);
    expect(tracker.pending).toBe(0);
    expect(shown.size).toBe(count);
    expect([...before].some((k) => !shown.has(k))).toBe(true); // the old squares did go away in the end
  });

  it('shows ground nobody was covering as soon as it is built (after a teleport)', () => {
    const tracker = createCellTracker();
    const selected = [];
    const shown = new Set();
    step(tracker, selected, 0, 0, 1e9, shown);
    step(tracker, selected, 20000, 0, 3, shown);
    expect(shown.size).toBe(3); // the 3 squares built so far are shown straight away
    step(tracker, selected, 20000, 0, 1e9, shown);
    expect(tracker.pending).toBe(0);
  });

  it('rebuilds out-of-date squares in place without hiding them, nearest first', () => {
    const tracker = createCellTracker();
    const selected = [];
    const shown = new Set();
    const count = step(tracker, selected, 0, 0, 1e9, shown);
    tracker.invalidate();
    let rebuilt = 0;
    let lastDistance = -1;
    for (let work = tracker.nextToBuild(0, 0); work; work = tracker.nextToBuild(0, 0)) {
      const d = distanceToCell(0, 0, work.cell);
      expect(d).toBeGreaterThanOrEqual(lastDistance - 1e-9);
      lastDistance = d;
      expect(work.entry).not.toBeNull(); // rebuilt where it stands
      tracker.markBuilt(work.cell, fake);
      tracker.resolve(
        (e) => shown.add(e.key),
        (e) => shown.delete(e.key),
      );
      expect(shown.size).toBe(count); // nothing flickered off
      rebuilt++;
    }
    expect(rebuilt).toBe(count);
  });

  it('tells the builder how many squares are still waiting, nearest first', () => {
    const tracker = createCellTracker();
    const selected = [];
    const count = selectCellsInto(0, 0, options, selected);
    tracker.setDesired(selected, count);
    let work = tracker.nextToBuild(0, 0);
    expect(work.waiting).toBe(count);
    expect(distanceToCell(0, 0, work.cell)).toBe(0); // the square under the vehicle comes first
    tracker.markBuilt(work.cell, fake);
    work = tracker.nextToBuild(0, 0);
    expect(work.waiting).toBe(count - 1);
    // Nothing waiting: nothing to hand out.
    for (; work; work = tracker.nextToBuild(0, 0)) tracker.markBuilt(work.cell, fake);
    expect(tracker.nextToBuild(0, 0)).toBeNull();
  });

  it('forgets everything on clear and reports each square once', () => {
    const tracker = createCellTracker();
    const selected = [];
    const shown = new Set();
    const count = step(tracker, selected, 0, 0, 1e9, shown);
    let released = 0;
    tracker.clear(() => released++);
    expect(released).toBe(count);
    expect(tracker.cells.size).toBe(0);
  });
});
