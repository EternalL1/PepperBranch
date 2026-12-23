import { expect, it } from 'vitest';
import { when } from './when';

const now = new Date('2026-12-23T18:00:00Z'); // 2 AM on the 24th in Manila
const plain = (s: string) => s.replace(/\u202f/g, ' ');

it('uses the reader’s day and clock, not the server’s', () => {
  expect(plain(when('2026-12-23T17:10:00Z', 'Asia/Manila', now))).toBe('Today, 1:10 AM');
  expect(when('2026-12-23T10:00:00Z', 'Asia/Manila', now)).toBe('Yesterday');
  expect(plain(when('2026-12-23T10:00:00Z', 'UTC', now))).toBe('Today, 10:00 AM');
});

it('then the weekday, then the date', () => {
  expect(when('2026-12-20T12:00:00Z', 'UTC', now)).toBe('Sunday');
  expect(when('2026-12-03T12:00:00Z', 'UTC', now)).toBe('Dec 3');
  expect(when('2025-12-03T12:00:00Z', 'UTC', now)).toBe('Dec 3, 2025');
});
