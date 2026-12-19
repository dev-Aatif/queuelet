import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRollingEtaMinutes,
  formatTicketCode,
  slugifyBusinessName,
  toJoinCode,
} from './queue.ts';
import type { Ticket } from './types.ts';

test('slugifyBusinessName normalizes names cleanly', () => {
  assert.equal(slugifyBusinessName('Roast & Co. Coffee'), 'roast-co-coffee');
  assert.equal(slugifyBusinessName('  Blue   Bottle!  '), 'blue-bottle');
  assert.equal(slugifyBusinessName('---'), 'my-queue');
});

test('toJoinCode derives short uppercase counter codes', () => {
  assert.equal(toJoinCode('roast-co-coffee'), 'ROAST-CO');
  assert.equal(toJoinCode('bakery'), 'BAKERY');
});

test('formatTicketCode formats prefixed and numeric tickets', () => {
  assert.equal(formatTicketCode('A', 1), '#A-001');
  assert.equal(formatTicketCode('q', 42), '#Q-042');
  assert.equal(formatTicketCode('', 7), '#007');
});

test('computeRollingEtaMinutes falls back to 3 min/guest when history is sparse', () => {
  const { avgPaceMin, estWaitMin } = computeRollingEtaMinutes([], 4);
  assert.equal(avgPaceMin, 3);
  assert.equal(estWaitMin, 12);
});

test('computeRollingEtaMinutes computes rolling median pace from served tickets', () => {
  const base = Date.parse('2026-12-19T10:00:00.000Z');
  const makeServed = (idx: number, waitMin: number): Ticket => ({
    id: `t-${idx}`,
    business_id: 'b-1',
    ticket_number: idx,
    ticket_code: `#A-00${idx}`,
    customer_name: `Guest ${idx}`,
    note: null,
    phone: null,
    source: 'qr',
    status: 'served',
    joined_at: new Date(base).toISOString(),
    called_at: new Date(base + waitMin * 60000).toISOString(),
    completed_at: new Date(base + waitMin * 60000).toISOString(),
  });

  const tickets = [makeServed(1, 4), makeServed(2, 6), makeServed(3, 8)];
  const { avgPaceMin, estWaitMin } = computeRollingEtaMinutes(tickets, 2);
  assert.equal(avgPaceMin, 3);
  assert.equal(estWaitMin, 6);
});
