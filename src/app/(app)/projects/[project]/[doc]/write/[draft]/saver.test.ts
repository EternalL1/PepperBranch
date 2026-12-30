import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Doc } from '@/lib/versioning/types';
import type { SaveStep, Saved } from '../actions';

const calls: { doc: Doc; step: SaveStep }[] = [];
let answer: () => Saved;
vi.mock('../actions', () => ({
  saveDraft: async (_id: string, doc: Doc, step: SaveStep) => {
    calls.push({ doc, step });
    return answer();
  },
  saveVersion: vi.fn(),
}));

const page = Object.assign(new EventTarget(), { hidden: false });
const store = new Map<string, string>();
vi.stubGlobal('window', new EventTarget());
vi.stubGlobal('document', page);
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });

const { Saver, readCopy, unsavedSaver } = await import('./saver');
const words = (text: string): Doc => [{ id: 'a', type: 'paragraph', runs: [{ text }] }];
const open = () => new Saver({ id: 'd', name: 'Mine', rev: 'r0' }, words(''));
/** Whether closing the tab asks first. */
const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  calls.length = 0;
  answer = () => 'saved';
});
afterEach(() => vi.useRealTimers());

test('a save that fails is kept, asked about, and tried again by itself', async () => {
  const saver = open();
  answer = () => {
    throw new Error('offline');
  };
  saver.change(words('one'));
  await vi.advanceTimersByTimeAsync(900);
  expect(saver.status).toBe('error');
  expect(readCopy('d')?.content).toEqual(words('one'));
  saver.leave();
  await vi.advanceTimersByTimeAsync(0);
  expect(asks()).toBe(true);
  expect(unsavedSaver('d')).toBe(saver);

  answer = () => 'saved';
  await vi.advanceTimersByTimeAsync(30_000);
  expect(saver.status).toBe('saved');
  // The same words are the same step, so a reply that got lost can't look like someone else's change.
  expect(new Set(calls.map((c) => c.step.rev)).size).toBe(1);
  expect(asks()).toBe(false);
  expect(readCopy('d')).toBeNull();
  expect(unsavedSaver('d')).toBeUndefined();
});

test('stops, and keeps your words, when the draft changed somewhere else', async () => {
  const saver = open();
  answer = () => 'changed';
  saver.change(words('mine'));
  await vi.advanceTimersByTimeAsync(900);
  saver.change(words('mine too'));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(saver.status).toBe('changed');
  expect(calls).toHaveLength(1);
  saver.leave();
  expect(readCopy('d')?.content).toEqual(words('mine too'));
  saver.discard();
  expect(readCopy('d')).toBeNull();
  expect(asks()).toBe(false);
});
