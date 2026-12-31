/**
 * The Divisione fixture's one future row is dated 31 December (scripts/seedSplitE2E.mts): on that day it
 * comes due, and no expense is left in the calendar for these specs to read. They are skipped that day.
 */
const today = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' }).format(new Date());

export const IS_NEW_YEARS_EVE = today === '31/12';
export const NEW_YEARS_EVE_REASON = 'on 31 December the fixture has nothing left in the calendar';
