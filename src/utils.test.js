import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, operationalPercent } from './utils.js';

test('calendar dates do not shift to the previous day in western time zones', () => {
  const previous = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try { assert.equal(formatDate('2026-11-29'), 'Nov 29, 2026'); }
  finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test('operational percentage is derived from equipment and handles an empty registry', () => {
  assert.equal(operationalPercent([]), 0);
  assert.equal(operationalPercent([{ status: 'Operational' }, { status: 'Needs Inspection' }, { status: 'Operational' }]), 67);
});
