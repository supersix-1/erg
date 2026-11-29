// The pure logic behind the endless terrain: which squares of sand to show, how to turn
// one square into mesh data, and how to swap squares without ever leaving a hole.
// Nothing here touches Three.js or the browser, so all of it is unit tested (tests/unit/chunks.test.js).
// terrain.js (the part that owns the real meshes) calls into this file.
//
// Vocabulary
//   cell    one square piece of sand, {x, z, size, level, ix, iz, key}. (x, z) is its corner
//           with the smaller numbers. Cells sit on a fixed grid, so a cell is always in the
//           same place no matter where the vehicle is.
//   level   0 is the biggest square (ROOT_SIZE, 1024 m). Each level down halves the size.
//   quadtree  the way the cells are chosen: start from big squares and keep cutting a square
//           into its four quarters while the vehicle is close to it.
//   skirt   a strip of triangles hanging down from a cell's four edges. Two neighbouring cells
//           of different sizes cut the same hill with different numbers of corner points, so a
//           hairline gap can open between them. The skirt hides it.
//   vertex  one corner point of the mesh (position, plus a normal that tells the light which
//           way the sand faces).

/** Side of the biggest squares, in metres. */
export const ROOT_SIZE = 1024;

/** Deepest level the cell key can hold (3 bits). With ROOT_SIZE 1024 that is 8 m squares. */
export const MAX_LEVEL = 7;

const KEY_RANGE = 16777216; // 2^24: room for squares up to 8 million cells away from the origin
const KEY_OFFSET = 8388608; // 2^23: makes negative grid numbers positive

/**
 * A single number that names a cell, so cells can be stored in a Map without building strings
 * (building strings every frame would feed the garbage collector).
 * @param {number} level @param {number} ix Grid column at that level. @param {number} iz Grid row.
 */
export function cellKey(level, ix, iz) {
  return (level * KEY_RANGE + (ix + KEY_OFFSET)) * KEY_RANGE + (iz + KEY_OFFSET);
}

/**
 * @typedef {object} Cell
 * @property {number} key
 * @property {number} level  0 = biggest.
 * @property {number} ix     Column on the grid of this level.
 * @property {number} iz     Row on the grid of this level.
 * @property {number} x      World X of the corner with the smaller numbers.
 * @property {number} z
 * @property {number} size   Side length in metres.
 */

/**
 * @typedef {object} SelectOptions
 * @property {number} [rootSize]       Side of the biggest squares (default ROOT_SIZE).
 * @property {number} minCell          Smallest square allowed, in metres (tuning.terrain.minCell).
 * @property {number} splitFactor      A square is cut in four when the vehicle is closer than
 *                                     splitFactor x its size (tuning.terrain.splitFactor).
 * @property {number} viewDistance     Squares farther away than this are not shown at all
 *                                     (tuning.terrain.viewDistance).
 */

/** How many levels of cutting `rootSize / minCell` allows (a 1024 m root and 16 m cells: 6). */
export function maxLevelFor(rootSize, minCell) {
  const levels = Math.floor(Math.log2(rootSize / Math.max(minCell, 1e-3)) + 1e-9);
  return Math.min(Math.max(levels, 0), MAX_LEVEL);
}

/** Shortest distance from the point (px, pz) to a square (zero if the point is inside it). */
export function distanceToCell(px, pz, cell) {
  const dx = Math.max(cell.x - px, 0, px - (cell.x + cell.size));
  const dz = Math.max(cell.z - pz, 0, pz - (cell.z + cell.size));
  return Math.sqrt(dx * dx + dz * dz);
}

/** Fill in every field of a cell object from its level and grid position. */
function setCell(cell, level, ix, iz, rootSize) {
  const size = rootSize / (1 << level);
  cell.key = cellKey(level, ix, iz);
  cell.level = level;
  cell.ix = ix;
  cell.iz = iz;
  cell.x = ix * size;
  cell.z = iz * size;
  cell.size = size;
  return cell;
}

// Scratch state for the recursive walk below, kept at module level so the walk allocates nothing.
const walk = { px: 0, pz: 0, rootSize: 0, maxLevel: 0, splitFactor: 0, out: /** @type {Cell[]} */ ([]), count: 0 };
const probe = { x: 0, z: 0, size: 0 };

function visit(level, ix, iz) {
  const size = walk.rootSize / (1 << level);
  probe.x = ix * size;
  probe.z = iz * size;
  probe.size = size;
  if (level < walk.maxLevel && distanceToCell(walk.px, walk.pz, probe) < walk.splitFactor * size) {
    const cx = ix * 2;
    const cz = iz * 2;
    visit(level + 1, cx, cz);
    visit(level + 1, cx + 1, cz);
    visit(level + 1, cx, cz + 1);
    visit(level + 1, cx + 1, cz + 1);
    return;
  }
  const slot = walk.count++;
  if (slot >= walk.out.length) walk.out.push({ key: 0, level: 0, ix: 0, iz: 0, x: 0, z: 0, size: 0 });
  setCell(walk.out[slot], level, ix, iz, walk.rootSize);
}

/**
 * Choose the squares to show around (x, z), writing them into `out` and reusing the cell objects
 * already in it (so calling this every frame creates no garbage). `out` may end up longer than
 * the answer: only the first `count` entries are valid, `count` is the return value.
 * @param {number} x @param {number} z  Where the vehicle is.
 * @param {SelectOptions} options
 * @param {Cell[]} out
 * @returns {number} How many cells were chosen.
 */
export function selectCellsInto(x, z, options, out) {
  const rootSize = options.rootSize ?? ROOT_SIZE;
  const view = options.viewDistance;
  walk.px = x;
  walk.pz = z;
  walk.rootSize = rootSize;
  walk.maxLevel = maxLevelFor(rootSize, options.minCell);
  walk.splitFactor = options.splitFactor;
  walk.out = out;
  walk.count = 0;
  const ix0 = Math.floor((x - view) / rootSize);
  const ix1 = Math.floor((x + view) / rootSize);
  const iz0 = Math.floor((z - view) / rootSize);
  const iz1 = Math.floor((z + view) / rootSize);
  for (let iz = iz0; iz <= iz1; iz++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      probe.x = ix * rootSize;
      probe.z = iz * rootSize;
      probe.size = rootSize;
      if (distanceToCell(x, z, probe) < view) visit(0, ix, iz);
    }
  }
  return walk.count;
}

/**
 * The squares to show around (x, z). The convenient version of selectCellsInto: it returns a
 * fresh array, which is fine for tests and one-off use but not for every frame.
 * @param {number} x @param {number} z
 * @param {SelectOptions} options
 * @returns {Cell[]}
 */
export function selectCells(x, z, options) {
  const out = [];
  const count = selectCellsInto(x, z, options, out);
  out.length = count;
  return out;
}

// --- Turning one cell into mesh data -------------------------------------------------------

/** How many vertices a cell with `verts` points per side has, skirt included. */
export function cellVertexCount(verts) {
  return verts * verts + 4 * (verts - 1);
}

/** How many index numbers (3 per triangle) a cell has, skirt included. */
export function cellIndexCount(verts) {
  const gridQuads = (verts - 1) * (verts - 1);
  const skirtQuads = 4 * (verts - 1);
  return (gridQuads + skirtQuads) * 6;
}

/**
 * The triangle list shared by every cell with `verts` points per side. The grid comes first
 * (vertex number = row * verts + column), then the skirt. Every triangle is wound
 * counter-clockwise as seen from outside the sand, which is what "front face" means to the
 * graphics card, so the top faces up and the skirt faces away from the cell.
 * @param {number} verts
 * @returns {Uint16Array}
 */
export function buildCellIndex(verts) {
  const index = new Uint16Array(cellIndexCount(verts));
  let n = 0;
  for (let iz = 0; iz < verts - 1; iz++) {
    for (let ix = 0; ix < verts - 1; ix++) {
      const a = iz * verts + ix; // this corner
      const b = a + verts; // one row further (+Z)
      index[n++] = a;
      index[n++] = b;
      index[n++] = a + 1;
      index[n++] = a + 1;
      index[n++] = b;
      index[n++] = b + 1;
    }
  }
  const ringLength = 4 * (verts - 1);
  const skirtStart = verts * verts;
  for (let k = 0; k < ringLength; k++) {
    const next = (k + 1) % ringLength;
    const top = perimeterVertex(verts, k);
    const topNext = perimeterVertex(verts, next);
    const low = skirtStart + k;
    const lowNext = skirtStart + next;
    index[n++] = top;
    index[n++] = topNext;
    index[n++] = low;
    index[n++] = topNext;
    index[n++] = lowNext;
    index[n++] = low;
  }
  return index;
}

/**
 * The grid vertex number of the k-th point walking once around the edge of the square:
 * along the near-Z edge, down the far-X edge, back along the far-Z edge, up the near-X edge.
 */
function perimeterVertex(verts, k) {
  const side = verts - 1;
  if (k < side) return k; // row 0, column k
  if (k < 2 * side) return (k - side) * verts + side; // column side, row k - side
  if (k < 3 * side) return side * verts + (side - (k - 2 * side)); // row side, columns going back
  return (side - (k - 3 * side)) * verts; // column 0, rows going back
}

/**
 * @typedef {object} CellData
 * @property {Float32Array} position  x, y, z per vertex. x and z are metres from the cell's corner;
 *                                    y is the real height of the sand.
 * @property {Float32Array} normal    Unit-length x, y, z per vertex.
 * @property {Uint16Array} index      Triangles (see buildCellIndex).
 * @property {number} minY            Lowest sand height in the cell (skirt not included).
 * @property {number} maxY            Highest sand height in the cell.
 * @property {number} skirtDepth      How far the skirt hangs below the edge, in metres.
 * @property {Float32Array} [heights] Scratch space, kept so the next build can reuse it.
 */

/**
 * Build the mesh data for one cell. Heights come only from `heightAt` (the one height source).
 *
 * To light the sand correctly each vertex needs a normal. Instead of asking for the slope at
 * every vertex, this samples one extra ring of heights around the edge of the cell and takes
 * the slope between the two neighbours of each vertex ("central differences"). Because that
 * ring is sampled at the true world positions, the vertices on a shared edge between two
 * same-size cells get the same normal from either side, so there is no lighting seam.
 *
 * @param {(x: number, z: number) => number} heightAt
 * @param {{x: number, z: number, size: number}} cell
 * @param {number} verts  Points per side (tuning.terrain.cellVerts), at least 2.
 * @param {{skirtDepth?: number, out?: Partial<CellData>}} [options]
 *   skirtDepth: metres the skirt hangs down (default size / 64).
 *   out: arrays from an earlier call to fill again instead of allocating new ones. Arrays that
 *   are missing or the wrong length are replaced; an index that is already the right length is
 *   assumed to be correct and left alone (it is the same for every cell).
 * @returns {CellData}
 */
export function buildCellData(heightAt, cell, verts, options = {}) {
  const out = /** @type {CellData} */ (options.out ?? {});
  const vertexCount = cellVertexCount(verts);
  const padded = verts + 2;
  if (!out.position || out.position.length !== vertexCount * 3) out.position = new Float32Array(vertexCount * 3);
  if (!out.normal || out.normal.length !== vertexCount * 3) out.normal = new Float32Array(vertexCount * 3);
  if (!out.heights || out.heights.length !== padded * padded) out.heights = new Float32Array(padded * padded);
  if (!out.index || out.index.length !== cellIndexCount(verts)) out.index = buildCellIndex(verts);

  const { position, normal, heights } = out;
  const step = cell.size / (verts - 1);
  const skirtDepth = options.skirtDepth ?? cell.size / 64;

  // 1. Sample the heights, one extra row and column on every side for the normals.
  let minY = Infinity;
  let maxY = -Infinity;
  for (let r = 0; r < padded; r++) {
    const z = cell.z + (r - 1) * step;
    for (let c = 0; c < padded; c++) {
      const at = r * padded + c;
      heights[at] = heightAt(cell.x + (c - 1) * step, z);
      const y = heights[at]; // read back so the range matches the rounded numbers actually stored
      if (r > 0 && r <= verts && c > 0 && c <= verts) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // 2. Grid vertices: position, and a normal from the heights on either side.
  const twoStep = 2 * step;
  for (let iz = 0; iz < verts; iz++) {
    for (let ix = 0; ix < verts; ix++) {
      const v = (iz * verts + ix) * 3;
      const h = (iz + 1) * padded + (ix + 1);
      position[v] = ix * step;
      position[v + 1] = heights[h];
      position[v + 2] = iz * step;
      // Slope along X and Z; the sand's normal leans away from the uphill side.
      const nx = (heights[h - 1] - heights[h + 1]) / twoStep;
      const nz = (heights[h - padded] - heights[h + padded]) / twoStep;
      const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      normal[v] = nx * inv;
      normal[v + 1] = inv;
      normal[v + 2] = nz * inv;
    }
  }

  // 3. Skirt vertices: a copy of every edge vertex, pushed straight down, same normal.
  const ringLength = 4 * (verts - 1);
  const skirtStart = verts * verts;
  for (let k = 0; k < ringLength; k++) {
    const top = perimeterVertex(verts, k) * 3;
    const low = (skirtStart + k) * 3;
    position[low] = position[top];
    position[low + 1] = position[top + 1] - skirtDepth;
    position[low + 2] = position[top + 2];
    normal[low] = normal[top];
    normal[low + 1] = normal[top + 1];
    normal[low + 2] = normal[top + 2];
  }

  out.minY = minY;
  out.maxY = maxY;
  out.skirtDepth = skirtDepth;
  return out;
}

// --- Swapping squares without holes -------------------------------------------------------

/**
 * @typedef {object} TrackedCell
 * @property {number} key @property {number} level @property {number} ix @property {number} iz
 * @property {number} x @property {number} z @property {number} size
 * @property {boolean} shown  True while it is part of the picture.
 * @property {number} version Which "generation" of height data it was built from.
 * @property {unknown} payload  Whatever the caller attached (terrain.js puts the mesh here).
 * @property {number} slot    Bookkeeping: where this entry sits in the tracker's list.
 * @property {number} under   Bookkeeping: how many wanted cells this (shown) cell is standing in for.
 * @property {number} missing Bookkeeping: how many of those are not built yet.
 */

/**
 * Remembers which cells are built, and decides which of them to show.
 *
 * The rule that prevents holes and double layers: the shown cells always tile the ground exactly
 * once. A cell the vehicle has moved away from is only swapped for its replacements when ALL of
 * the replacements are built:
 *   - splitting: the big square stays until every one of the smaller squares that replace it is
 *     ready, then they all appear in the same frame;
 *   - merging: the small squares stay until the one big square that replaces them is ready.
 * Ground that was never shown (the far edge of the view, or after a teleport) is shown as soon
 * as its cell is built, because there is nothing to keep showing instead.
 *
 * Usage each frame: setDesired() with the new selection, then build whatever nextToBuild()
 * hands out (as many as the time budget allows) calling markBuilt() for each, then resolve().
 * It allocates nothing in that cycle once its tables have grown to their working size.
 */
export function createCellTracker() {
  /** @type {Map<number, TrackedCell>} */
  const built = new Map();
  /** @type {TrackedCell[]} The same entries as `built`, as an array that is cheap to loop over. */
  const list = [];
  /** @type {Cell[]} */
  const desired = [];
  let desiredCount = 0;
  const desiredKeys = new Set();
  /** @type {(TrackedCell | null)[]} */
  const desiredEntry = [];
  /** @type {(TrackedCell | null)[]} */
  const coverOf = [];
  let version = 0;
  let pending = 0;
  /** @type {TrackedCell[]} Entries that were released, kept to be filled in again (no garbage). */
  const spareEntries = [];
  const work = { cell: /** @type {Cell | null} */ (null), entry: /** @type {TrackedCell | null} */ (null), waiting: 0 };

  /** The key of the ancestor of (level, ix, iz) that lives at `ancestorLevel`. */
  function ancestorKey(level, ix, iz, ancestorLevel) {
    const shift = level - ancestorLevel;
    return cellKey(ancestorLevel, ix >> shift, iz >> shift);
  }

  /** @param {number} index Remove list[index] by moving the last entry into its place. */
  function removeFromList(index) {
    const last = list.pop();
    if (index < list.length) {
      list[index] = /** @type {TrackedCell} */ (last);
      list[index].slot = index;
    }
  }

  return {
    /** Every built cell, shown or not. Read only. */
    cells: built,

    /** How many wanted cells are not on screen yet (not built, or built and waiting for siblings). */
    get pending() {
      return pending;
    },

    /**
     * Say which cells should be on screen. The cells are copied, so the caller may reuse its array.
     * @param {Cell[]} cells @param {number} count
     */
    setDesired(cells, count) {
      while (desired.length < count) {
        desired.push({ key: 0, level: 0, ix: 0, iz: 0, x: 0, z: 0, size: 0 });
        desiredEntry.push(null);
        coverOf.push(null);
      }
      desiredCount = count;
      desiredKeys.clear();
      for (let i = 0; i < count; i++) {
        const s = cells[i];
        const d = desired[i];
        d.key = s.key;
        d.level = s.level;
        d.ix = s.ix;
        d.iz = s.iz;
        d.x = s.x;
        d.z = s.z;
        d.size = s.size;
        desiredKeys.add(s.key);
      }
    },

    /** Everything built so far is out of date (the heights changed); rebuild it where it stands. */
    invalidate() {
      version++;
    },

    /**
     * The next cell to build: the nearest one (to px, pz) that is wanted but not built, or built
     * from old height data. Returns a shared object {cell, entry, waiting}, valid until the next
     * call: `entry` is null for a brand-new cell, or the existing entry to rebuild in place, and
     * `waiting` is how many wanted cells still need building (this one included), which tells the
     * caller whether it is a small top-up or a big backlog.
     * Cells still on screen from an older selection are refreshed last.
     * @returns {{cell: Cell, entry: TrackedCell | null, waiting: number} | null}
     */
    nextToBuild(px, pz) {
      let best = Infinity;
      let bestCell = null;
      let bestEntry = null;
      let waiting = 0;
      for (let i = 0; i < desiredCount; i++) {
        const d = desired[i];
        const e = built.get(d.key) ?? null;
        if (e && e.version === version) continue;
        waiting++;
        const dist = distanceToCell(px, pz, d);
        if (dist < best) {
          best = dist;
          bestCell = d;
          bestEntry = e;
        }
      }
      if (bestCell === null) {
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (e.version === version || !e.shown) continue;
          const dist = distanceToCell(px, pz, e);
          if (dist < best) {
            best = dist;
            bestCell = e;
            bestEntry = e;
          }
        }
      }
      if (bestCell === null) return null;
      work.cell = bestCell;
      work.entry = bestEntry;
      work.waiting = waiting || 1;
      return /** @type {any} */ (work);
    },

    /**
     * Record that a cell has been built (a new cell, or a rebuilt one). A new cell starts hidden;
     * resolve() decides when to show it.
     * @param {Cell} cell @param {unknown} payload  Attached to the entry for the caller's use.
     * @returns {TrackedCell}
     */
    markBuilt(cell, payload) {
      let e = built.get(cell.key);
      if (!e) {
        e = spareEntries.pop() ?? {
          key: 0, level: 0, ix: 0, iz: 0, x: 0, z: 0, size: 0,
          shown: false, version: 0, payload: null, slot: 0, under: 0, missing: 0,
        };
        e.key = cell.key;
        e.level = cell.level;
        e.ix = cell.ix;
        e.iz = cell.iz;
        e.x = cell.x;
        e.z = cell.z;
        e.size = cell.size;
        e.shown = false;
        e.under = 0;
        e.missing = 0;
        e.slot = list.length;
        built.set(cell.key, e);
        list.push(e);
      }
      e.version = version;
      e.payload = payload;
      return e;
    },

    /**
     * Decide what is shown. Calls `onShow(entry)` for a cell that just became visible and
     * `onRelease(entry)` for one that is gone for good (visible or not; the caller should hide
     * it and recycle its payload, and must not keep the entry itself, which is reused).
     * Everything else keeps its state.
     * @param {(e: TrackedCell) => void} onShow
     * @param {(e: TrackedCell) => void} onRelease
     */
    resolve(onShow, onRelease) {
      for (let i = 0; i < list.length; i++) {
        list[i].under = 0;
        list[i].missing = 0;
      }

      // Pass 1: for each wanted cell, is it built, and is a bigger shown cell standing in for it?
      for (let i = 0; i < desiredCount; i++) {
        const d = desired[i];
        const entry = built.get(d.key) ?? null;
        desiredEntry[i] = entry;
        coverOf[i] = null;
        for (let l = d.level - 1; l >= 0; l--) {
          const a = built.get(ancestorKey(d.level, d.ix, d.iz, l));
          if (a && a.shown) {
            coverOf[i] = a;
            a.under++;
            if (!entry) a.missing++;
            break;
          }
        }
      }

      // Pass 2: show wanted cells that are ready. A group of small cells replacing a big one
      // waits until every one of them is built.
      pending = 0;
      for (let i = 0; i < desiredCount; i++) {
        const e = desiredEntry[i];
        if (!e) {
          pending++;
        } else if (!e.shown) {
          const cover = coverOf[i];
          if (cover && cover.missing > 0) {
            pending++;
          } else {
            e.shown = true;
            onShow(e);
          }
        }
      }

      // Pass 3: retire cells that are no longer needed. Walking backwards makes it safe to
      // remove an entry while looping.
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (desiredKeys.has(e.key)) continue;
        let retire;
        if (!e.shown) {
          retire = true; // built early for a group that never completed
        } else if (e.under > 0) {
          retire = e.missing === 0; // a big cell: gone once all of its replacements are on screen
        } else {
          // No wanted cell is waiting on it. If it sits inside a wanted big cell, it gives way once
          // that big cell is on screen; otherwise nobody wants this ground any more.
          retire = true;
          for (let l = e.level - 1; l >= 0; l--) {
            const k = ancestorKey(e.level, e.ix, e.iz, l);
            if (desiredKeys.has(k)) {
              retire = built.get(k)?.shown === true;
              break;
            }
          }
        }
        if (retire) {
          built.delete(e.key);
          removeFromList(i);
          onRelease(e);
          e.payload = null;
          spareEntries.push(e); // the caller must not keep the entry after onRelease returns
        }
      }
    },

    /** Forget everything, calling onRelease for every built cell. */
    clear(onRelease) {
      for (let i = 0; i < list.length; i++) {
        onRelease(list[i]);
        list[i].payload = null;
        spareEntries.push(list[i]);
      }
      list.length = 0;
      built.clear();
      desiredCount = 0;
      desiredKeys.clear();
      pending = 0;
    },
  };
}
