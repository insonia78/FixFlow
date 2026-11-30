import { afterEach, describe, expect, it } from 'vitest';
import { formatDate, operationalPercent } from './utils.js';

describe('formatDate', () => {
  const previousTimezone = process.env.TZ;

  afterEach(() => {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  });

  it('does not shift calendar dates to the previous day in western time zones', () => {
    process.env.TZ = 'America/New_York';
    expect(formatDate('2026-11-29')).toBe('Nov 29, 2026');
  });
});

describe('operationalPercent', () => {
  it('handles an empty registry and calculates the operational share', () => {
    expect(operationalPercent([])).toBe(0);
    expect(operationalPercent([
      { status: 'Operational' },
      { status: 'Needs Inspection' },
      { status: 'Operational' }
    ])).toBe(67);
  });
});
