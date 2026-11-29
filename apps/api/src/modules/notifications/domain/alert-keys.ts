/** `YYYY-MM`, the month part of every P4 dedupe key. */
export const yearMonthKey = (year: number, month: number): string => `${year}-${String(month).padStart(2, '0')}`;
