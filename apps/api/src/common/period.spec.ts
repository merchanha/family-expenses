import { dateOnlyToDate, dateToDateOnly, datesBetween, explicitPeriod, monthPeriod, nextMidnightInTimeZone, periodOrCurrentMonth, shiftMonth, startOfDayInTimeZone, todayInTimeZone } from './period';

const BA = 'America/Argentina/Buenos_Aires'; // UTC−3

describe('period helpers', () => {
  it('monthPeriod covers the whole calendar month, including leap February', () => {
    expect(monthPeriod(2026, 11)).toEqual({ from: '2026-11-01', to: '2026-11-30', year: 2026, month: 11 });
    expect(monthPeriod(2028, 2)).toEqual({ from: '2028-02-01', to: '2028-02-29', year: 2028, month: 2 });
    expect(monthPeriod(2026, 12).to).toBe('2026-12-31');
  });

  it('todayInTimeZone uses the household timezone, not UTC', () => {
    // 02:00 UTC on Dec 1 is still Nov 30 in Buenos Aires.
    expect(todayInTimeZone(new Date('2026-12-01T02:00:00Z'), BA)).toBe('2026-11-30');
    expect(todayInTimeZone(new Date('2026-12-01T02:00:00Z'), 'UTC')).toBe('2026-12-01');
  });

  it('periodOrCurrentMonth defaults to the current month in the household timezone', () => {
    expect(periodOrCurrentMonth({}, new Date('2026-12-01T02:00:00Z'), BA)).toMatchObject({ year: 2026, month: 11 });
    expect(periodOrCurrentMonth({}, new Date('2026-12-01T04:00:00Z'), BA)).toMatchObject({ year: 2026, month: 12 });
  });

  it('explicit periods win and from/to has no year/month', () => {
    expect(explicitPeriod({ from: '2026-01-05', to: '2026-02-10' })).toEqual({ from: '2026-01-05', to: '2026-02-10', year: null, month: null });
    expect(explicitPeriod({})).toBeNull();
    expect(periodOrCurrentMonth({ year: 2025, month: 3 }, new Date(), BA).from).toBe('2025-03-01');
  });

  it('date-only conversions round-trip', () => {
    expect(dateToDateOnly(dateOnlyToDate('2026-02-28'))).toBe('2026-02-28');
  });

  it('shiftMonth crosses year boundaries both ways', () => {
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 3, -5)).toEqual({ year: 2025, month: 10 });
    expect(shiftMonth(2026, 11, 0)).toEqual({ year: 2026, month: 11 });
  });

  it('datesBetween lists inclusive days, across month ends, empty when reversed', () => {
    expect(datesBetween('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
    expect(datesBetween('2026-11-01', '2026-11-01')).toEqual(['2026-11-01']);
    expect(datesBetween('2026-11-02', '2026-11-01')).toEqual([]);
    expect(datesBetween('2026-11-01', '2026-11-30')).toHaveLength(30);
  });

  it('nextMidnightInTimeZone: next local midnight as a UTC instant (Buenos Aires = UTC−3, no DST)', () => {
    const tz = 'America/Argentina/Buenos_Aires';
    expect(nextMidnightInTimeZone(new Date('2026-11-29T12:00:00Z'), tz).toISOString()).toBe('2026-11-30T03:00:00.000Z');
    // 01:30 UTC on the 30th is still the 29th in Buenos Aires.
    expect(nextMidnightInTimeZone(new Date('2026-11-30T01:30:00Z'), tz).toISOString()).toBe('2026-11-30T03:00:00.000Z');
    expect(nextMidnightInTimeZone(new Date('2026-11-30T03:00:00Z'), tz).toISOString()).toBe('2026-12-01T03:00:00.000Z');
    expect(nextMidnightInTimeZone(new Date('2026-12-31T20:00:00Z'), tz).toISOString()).toBe('2027-01-01T03:00:00.000Z');
  });

  it('startOfDayInTimeZone handles DST and positive offsets', () => {
    // New York: EST (−5) on 2026-11-02, EDT (−4) on 2026-03-09 (DST began 2026-03-08).
    expect(startOfDayInTimeZone('2026-11-02', 'America/New_York').toISOString()).toBe('2026-11-02T05:00:00.000Z');
    expect(startOfDayInTimeZone('2026-03-09', 'America/New_York').toISOString()).toBe('2026-03-09T04:00:00.000Z');
    expect(startOfDayInTimeZone('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z');
    expect(startOfDayInTimeZone('2026-11-30', 'Asia/Tokyo').toISOString()).toBe('2026-11-29T15:00:00.000Z');
    expect(startOfDayInTimeZone('2026-11-30', 'UTC').toISOString()).toBe('2026-11-30T00:00:00.000Z');
  });
});
