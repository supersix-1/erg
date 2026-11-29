import { describe, expect, it } from 'vitest';
import { createEvents } from '../../src/core/events.js';

describe('events', () => {
  it('delivers payloads to listeners and stops after unsubscribe', () => {
    const events = createEvents();
    const got = [];
    const off = events.on('ping', (p) => got.push(p));
    events.emit('ping', 1);
    off();
    events.emit('ping', 2);
    expect(got).toEqual([1]);
  });

  it('emitting with no listeners is fine', () => {
    expect(() => createEvents().emit('nobody')).not.toThrow();
  });
});
