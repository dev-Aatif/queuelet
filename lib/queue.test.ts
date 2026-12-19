import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeQueueStats,
  computeRollingEtaMinutes,
  formatElapsedTimer,
  formatPartyNote,
  formatTicketCode,
  parsePartyNote,
  slugifyBusinessName,
  toJoinCode,
} from './queue.ts';
import type { Ticket } from './types.ts';

test('slugifyBusinessName normalizes names cleanly', () => {
  assert.equal(slugifyBusinessName('Chai Khana'), 'chai-khana');
  assert.equal(slugifyBusinessName('Roast & Co. Coffee'), 'roast-co-coffee');
  assert.equal(slugifyBusinessName('---'), 'my-queue');
});

test('toJoinCode derives short uppercase counter codes', () => {
  assert.equal(toJoinCode('chai-khana'), 'CHAI-KHANA');
  assert.equal(toJoinCode('bakery'), 'BAKERY');
});

test('formatTicketCode formats prefixed and numeric tickets', () => {
  assert.equal(formatTicketCode('A', 1), '#A-001');
  assert.equal(formatTicketCode('q', 42), '#Q-042');
  assert.equal(formatTicketCode('', 7), '#007');
});

test('formatElapsedTimer formats mm:ss accurately', () => {
  const base = Date.parse('2026-12-19T10:00:00.000Z');
  assert.equal(
    formatElapsedTimer(new Date(base).toISOString(), base + 74000),
    '01:14'
  );
});

test('computeRollingEtaMinutes falls back to 3 min/guest when history is sparse', () => {
  const { avgPaceMin, estWaitMin } = computeRollingEtaMinutes([], 4);
  assert.equal(avgPaceMin, 3);
  assert.equal(estWaitMin, 12);
});

test('computeQueueStats tracks longest wait, peak wait, and skipped/left counts', () => {
  const base = Date.parse('2026-12-19T10:00:00.000Z');
  const now = base + 20 * 60000;
  const tickets: Ticket[] = [
    {
      id: 't-1',
      business_id: 'b-1',
      ticket_number: 1,
      ticket_code: '#A-001',
      customer_name: 'Bilal',
      note: null,
      phone: null,
      source: 'qr',
      status: 'served',
      joined_at: new Date(base).toISOString(),
      called_at: new Date(base + 12 * 60000).toISOString(),
      completed_at: new Date(base + 14 * 60000).toISOString(),
    },
    {
      id: 't-2',
      business_id: 'b-1',
      ticket_number: 2,
      ticket_code: '#A-002',
      customer_name: 'Ayesha',
      note: null,
      phone: null,
      source: 'manual',
      status: 'skipped',
      joined_at: new Date(base).toISOString(),
      called_at: null,
      completed_at: new Date(base + 5 * 60000).toISOString(),
    },
    {
      id: 't-3',
      business_id: 'b-1',
      ticket_number: 3,
      ticket_code: '#A-003',
      customer_name: 'Hamza',
      note: null,
      phone: null,
      source: 'walk-in',
      status: 'waiting',
      joined_at: new Date(base + 6 * 60000).toISOString(),
      called_at: null,
      completed_at: null,
    },
  ];

  const stats = computeQueueStats(tickets, now);
  assert.equal(stats.waitingCount, 1);
  assert.equal(stats.servedTodayCount, 1);
  assert.equal(stats.skippedOrLeftCount, 1);
  assert.equal(stats.peakWaitMinutes, 12);
  assert.equal(stats.longestWaitingMinutes, 14);
});

test('formatPartyNote and parsePartyNote handle party size and optional notes cleanly', () => {
  assert.equal(formatPartyNote('Solo (1)'), 'Solo (1)');
  assert.equal(formatPartyNote('3-5 people', 'Karak Chai'), '3-5 people · Karak Chai');
  assert.equal(formatPartyNote('12 people', 'Family dinner'), '12 people · Family dinner');

  assert.deepEqual(parsePartyNote('Solo (1)'), {
    partyLabel: 'Solo (1)',
    extraNote: null,
  });
  assert.deepEqual(parsePartyNote('3-5 people · Karak Chai'), {
    partyLabel: '3-5 people',
    extraNote: 'Karak Chai',
  });
  assert.deepEqual(parsePartyNote('6-8 people'), {
    partyLabel: '6-8 people',
    extraNote: null,
  });
  assert.deepEqual(parsePartyNote('12 people · Family dinner'), {
    partyLabel: '12 people',
    extraNote: 'Family dinner',
  });
  assert.deepEqual(parsePartyNote('9+ group · Corner booth'), {
    partyLabel: '9+ group',
    extraNote: 'Corner booth',
  });
  assert.deepEqual(parsePartyNote('Window seat'), {
    partyLabel: null,
    extraNote: 'Window seat',
  });
  assert.deepEqual(parsePartyNote(null), {
    partyLabel: null,
    extraNote: null,
  });
});
