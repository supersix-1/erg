import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/tuning.js';

// The debug panel can only build sliders for numbers, true/false values and
// '#rrggbb' colours. This test stops anything else sneaking into the settings file.
function walk(object, path, problems) {
  for (const [key, value] of Object.entries(object)) {
    const full = path ? `${path}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) walk(value, full, problems);
    else if (typeof value === 'number') {
      if (!Number.isFinite(value)) problems.push(`${full} is not a finite number`);
    } else if (typeof value === 'string') {
      if (!/^#[0-9a-f]{6}$/i.test(value)) problems.push(`${full} is a string but not a #rrggbb colour`);
    } else if (typeof value !== 'boolean') problems.push(`${full} has unsupported type ${typeof value}`);
  }
}

describe('tuning.js', () => {
  it('only contains numbers, booleans and colours', () => {
    const problems = [];
    walk(tuning, '', problems);
    expect(problems).toEqual([]);
  });
});
