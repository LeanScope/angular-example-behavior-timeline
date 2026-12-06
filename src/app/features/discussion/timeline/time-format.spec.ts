import { durationLabel } from './time-format';

describe('durationLabel', () => {
  it('rounds to the minute and names the unit', () => {
    expect(durationLabel(20)).toBe('< 1 min');
    expect(durationLabel(866)).toBe('14 min');
    expect(durationLabel(3900)).toBe('1 h 05 min');
  });
});
