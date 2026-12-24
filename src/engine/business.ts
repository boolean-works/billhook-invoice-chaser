import { at } from "./time"

/**
 * The sample business. It is fictional: the name was checked against Companies House and the web, the phone number
 * is in Ofcom's range reserved for drama, and every email address is @example.com.
 */
export const BUSINESS = {
  name: "Tollcraig Joinery & Shopfitting",
  short: "Tollcraig",
  area: "Govan",
  city: "Glasgow",
  phone: "0141 496 0518",
  email: "accounts.tollcraig@example.com",
  sender: "Morag",
  senderRole: "Office manager",
  bank: "sort code 00-00-00, account 00000000 (sample details)",
  vat: "Sample VAT number: not registered",
} as const

/** Reminders go out at 10:00 London time on working days: never at weekends or on Scottish bank holidays. */
export const SEND_HOUR = 10
/** No invoice gets two reminders less than three days apart, whatever the ladder says. */
export const MIN_GAP_DAYS = 3
/** A promise to pay pauses reminders until two days after the promised date. */
export const PROMISE_GRACE_DAYS = 2
/** Promises further out than this need a payment plan agreed by a person, not a pause. */
export const MAX_PROMISE_DAYS = 60
/** A payment counts as "after a reminder" if it lands within this many days of one. */
export const RESPONSE_DAYS = 7

/** The demo opens at 08:30 on Monday 1 March 2027, before the morning's reminders go. */
export const DEMO_START = at("2027-03-01", 8, 30)
/** The day the sample business switched Billhook on and imported its open invoices. */
export const HISTORY_START = at("2027-01-05", 9, 0)
