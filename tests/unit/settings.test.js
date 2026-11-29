import { describe, expect, it } from 'vitest';
import { createEvents } from '../../src/core/events.js';
import { createSettings, DEFAULTS } from '../../src/core/settings.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v), data };
}

describe('player settings', () => {
  it('starts from the defaults', () => {
    const settings = createSettings(createEvents(), fakeStorage());
    expect(settings.all()).toEqual(DEFAULTS);
  });

  it('remembers a change and announces it', () => {
    const storage = fakeStorage();
    const events = createEvents();
    const heard = [];
    events.on('settings:changed', (e) => heard.push(e));
    createSettings(events, storage).set('cameraShake', false);
    expect(heard).toEqual([{ name: 'cameraShake', value: false }]);
    expect(createSettings(createEvents(), storage).get('cameraShake')).toBe(false);
  });

  it('ignores unknown names, wrong types and corrupt saved data', () => {
    const settings = createSettings(createEvents(), fakeStorage({ 'erg.settings.v1': '{not json' }));
    settings.set('volume', 'loud');
    settings.set('nonsense', 1);
    expect(settings.all()).toEqual(DEFAULTS);
  });
});
