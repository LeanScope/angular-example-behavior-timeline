import type { PendingQuestion } from '../../../leanscope/agent-server.types';
import { DEFAULT_SLOT_KEYS, hostSlotKeys, slotKeyOf, slotOf, useSlotKeys } from './slots';

const asking = (key: string) => ({ fieldKeys: [key], schema: { properties: { [key]: {} } } }) as unknown as PendingQuestion;

describe('slot keys bound in Author mode', () => {
  afterEach(() => useSlotKeys({}));

  it('answers the default keys in their places', () => {
    expect(DEFAULT_SLOT_KEYS['interview-guide']).toBe('document');
    expect(slotOf(asking('document'))).toEqual({ kind: 'zone', zone: 'interview-guide' });
    expect(hostSlotKeys()).toContain('brief');
  });

  it('moves a place to the key an author bound, and lets the old key go', () => {
    useSlotKeys({ 'interview-guide': 'leitfaden' });
    expect(slotKeyOf('interview-guide')).toBe('leitfaden');
    expect(slotOf(asking('leitfaden'))).toEqual({ kind: 'zone', zone: 'interview-guide' });
    expect(slotOf(asking('document'))).toBeNull();
    expect(hostSlotKeys()).toContain('leitfaden');
    expect(hostSlotKeys()).not.toContain('document');
    // Other places keep their defaults.
    expect(slotKeyOf('screener')).toBe('screener');
  });
});
