import { describe, expect, it } from 'vitest';
import { fmtHour, hoursFor, istParts, openStatus } from './hours';

/** A moment given as India wall-clock time (IST = UTC+5:30). */
const ist = (y: number, mo: number, d: number, h: number, mi = 0) =>
  new Date(Date.UTC(y, mo - 1, d, h, mi) - 330 * 60_000);

// 3 Dec 2026 is a Thursday (open 9 AM – 8 PM); 2 Dec 2026 is a Wednesday (9 AM – 6 PM).
describe('openStatus on a normal day (Thursday)', () => {
  it('is closed at 8:59 and says when it opens', () => {
    expect(openStatus(ist(2026, 12, 3, 8, 59))).toEqual({ open: false, label: 'Closed, opens 9 AM', day: 4 });
  });
  it('opens at 9:00', () => {
    expect(openStatus(ist(2026, 12, 3, 9, 0))).toEqual({ open: true, label: 'Open now, closes 8 PM', day: 4 });
  });
  it('is still open at 19:59', () => {
    expect(openStatus(ist(2026, 12, 3, 19, 59)).open).toBe(true);
  });
  it('closes at 20:00 and points to tomorrow', () => {
    expect(openStatus(ist(2026, 12, 3, 20, 0))).toEqual({ open: false, label: 'Closed, opens 9 AM tomorrow', day: 4 });
  });
});

describe('openStatus on Wednesday (closes 6 PM)', () => {
  it('is open at 17:59 and says it closes at 6 PM', () => {
    expect(openStatus(ist(2026, 12, 2, 17, 59))).toEqual({ open: true, label: 'Open now, closes 6 PM', day: 3 });
  });
  it('is closed at 18:00', () => {
    expect(openStatus(ist(2026, 12, 2, 18, 0))).toEqual({ open: false, label: 'Closed, opens 9 AM tomorrow', day: 3 });
  });
});

describe('IST conversion', () => {
  it('moves to the next day when UTC is still on the previous evening', () => {
    // Tue 1 Dec 2026, 19:00 UTC = Wed 2 Dec, 00:30 IST
    const at = new Date(Date.UTC(2026, 11, 1, 19, 0));
    expect(istParts(at)).toEqual({ day: 3, hour: 0.5 });
    expect(openStatus(at)).toEqual({ open: false, label: 'Closed, opens 9 AM', day: 3 });
  });
  it('stays on the same day just before UTC midnight', () => {
    // Tue 1 Dec 2026, 18:29 UTC = Tue 1 Dec, 23:59 IST
    expect(istParts(new Date(Date.UTC(2026, 11, 1, 18, 29)))).toEqual({ day: 2, hour: 23 + 59 / 60 });
  });
  it('ignores the visitor clock: the same instant gives the same answer everywhere', () => {
    const at = ist(2026, 12, 3, 9, 30);
    expect(istParts(at)).toEqual({ day: 4, hour: 9.5 });
  });
  it('wraps Saturday night into Sunday', () => {
    // Sat 5 Dec 2026, 20:00 UTC = Sun 6 Dec, 01:30 IST
    expect(istParts(new Date(Date.UTC(2026, 11, 5, 20, 0))).day).toBe(0);
  });
});

describe('hoursFor', () => {
  it('has Wednesday closing at 6 PM and every other day at 8 PM', () => {
    expect(hoursFor(3)).toMatchObject({ name: 'Wednesday', opens: 9, closes: 18 });
    for (const d of [0, 1, 2, 4, 5, 6]) expect(hoursFor(d)).toMatchObject({ opens: 9, closes: 20 });
  });
  it('throws for a day that does not exist', () => {
    expect(() => hoursFor(7)).toThrow();
  });
});

describe('fmtHour', () => {
  it('formats 12-hour times', () => {
    expect(fmtHour(9)).toBe('9 AM');
    expect(fmtHour(12)).toBe('12 PM');
    expect(fmtHour(15)).toBe('3 PM');
    expect(fmtHour(18)).toBe('6 PM');
    expect(fmtHour(20)).toBe('8 PM');
    expect(fmtHour(0)).toBe('12 AM');
  });
  it('drops minutes', () => {
    expect(fmtHour(9.5)).toBe('9 AM');
  });
});
