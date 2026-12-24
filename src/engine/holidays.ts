/**
 * Scottish bank holidays, 2026 and 2027, copied from GOV.UK's official feed (https://www.gov.uk/bank-holidays.json,
 * division "scotland"), fetched 24 December 2026. Reminders never go out on these days or at weekends.
 */
export const SCOTTISH_BANK_HOLIDAYS: ReadonlyArray<readonly [string, string]> = [
  ["2026-01-01", "New Year’s Day"],
  ["2026-01-02", "2nd January"],
  ["2026-04-03", "Good Friday"],
  ["2026-05-04", "Early May bank holiday"],
  ["2026-05-25", "Spring bank holiday"],
  ["2026-06-15", "World Cup bank holiday"],
  ["2026-08-03", "Summer bank holiday"],
  ["2026-11-30", "St Andrew’s Day"],
  ["2026-12-25", "Christmas Day"],
  ["2026-12-28", "Boxing Day"],
  ["2027-01-01", "New Year’s Day"],
  ["2027-01-04", "2nd January"],
  ["2027-03-26", "Good Friday"],
  ["2027-05-03", "Early May bank holiday"],
  ["2027-05-31", "Spring bank holiday"],
  ["2027-08-02", "Summer bank holiday"],
  ["2027-11-30", "St Andrew’s Day"],
  ["2027-12-27", "Christmas Day"],
  ["2027-12-28", "Boxing Day"],
]

const SET = new Set(SCOTTISH_BANK_HOLIDAYS.map(([d]) => d))
export const isBankHoliday = (dateKey: string) => SET.has(dateKey)
export const holidayName = (dateKey: string) => SCOTTISH_BANK_HOLIDAYS.find(([d]) => d === dateKey)?.[1]
