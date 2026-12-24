# Billhook: invoice chasing for UK trades

Billhook chases unpaid invoices so the owner doesn't have to. It sends a polite reminder ladder, and every email carries a pay-now link for that one invoice. The ladder pauses the moment a customer queries an invoice or promises a date. For business customers, it works out what statutory late-payment interest could be claimed. It never shows that to consumers, and it never adds interest by itself.

**Live demo:** https://billhook-invoice-chaser.vercel.app

![Billhook: outbox and an invoice with its history](screenshots/cover.png)

> **Sample content.**
> - Tollcraig Joinery & Shopfitting in Govan, Glasgow is fictional, and so are its customers and invoices.
> - Phone numbers come from Ofcom's range reserved for drama (0141 496 0xxx), and every email address is @example.com.
> - The bank details are zeros and labelled as samples.
> - The numbers come from a simulated run through the real engine, and the pages say so. They are not client results.

## Who it's for and what it gets them

**Who:** UK trades and small B2B firms that invoice on 14 or 30 days and lose hours every week chasing. Joiners, shopfitters, electricians, print shops, agencies, cleaners.

**What it gets them:** money in sooner without the awkward phone calls, and without sounding like a debt collector. The customer stays a customer.

**The sample run** (5 January to 1 March 2027, 112 invoices to 32 customers):
- 159 reminders sent. 51 earlier steps were skipped because the invoice arrived already late, so customers never got a burst of catch-up emails.
- £134,627.35 collected, of which £50,413.75 came through reminders' own pay-now links (18 payments).
- £113,246.35 was paid within 7 days of a reminder for that invoice. That shows timing only: some would have been paid anyway.
- 10 customer replies: 3 queries, 6 promises to pay and 1 "we've already paid". There were 9 pauses, and no customer got a reminder while their pause was open.
- On 1 March: £127,060.00 owed, of which £37,967.25 is overdue, across 16 invoices. Days sales outstanding is 45. The median payment came 6 days after the due date.
- One invoice has finished its ladder unpaid and is flagged for a phone call.

## Try it

1. Open **[/demo](https://billhook-invoice-chaser.vercel.app/demo)**. The clock is at Monday 1 March, 08:30, and 14 reminders are lined up for 10:00.
2. Press **Next send**. Each customer gets at most one email that day.
3. In the **outbox**, act as the customer:
   - **Pay now** opens that invoice's sandbox pay page. Paying settles it and stops the ladder.
   - **Query the invoice** pauses that invoice's reminders straight away.
   - **Promise to pay** pauses reminders until two days after the promised date.
4. In **Invoices**, open INV-2111 (Briar & Pine Interiors, a business). You'll see the history and the statutory interest worked out. Then open INV-2187 (Fiona Baird, a homeowner): no interest is shown.
5. In **Reminder ladder**, type "debt collector" into a template. It can't be saved.
6. In **Import**, use the sample CSV: 9 invoices are imported and 5 rows are rejected, each with its reason.
7. Use the **interest calculator** for any amount and dates.

Everything runs in your browser and persists until you press **Reset the demo**. Nothing is emailed and no card is charged.

## How it works

**The ladder** has five steps:
- a heads-up 3 days before the due date;
- one on the due date;
- one each at 7, 14 and 30 days late.

Tone runs from friendly to plain to firm. The 30-day step is firm, never threatening. Every step can be switched off, moved and rewritten.

**When reminders go**
- At 10:00 London time, on working days only. Never at weekends or on Scottish bank holidays (from GOV.UK's official feed).
- One email per customer per day.
- Never less than 3 days apart on the same invoice.
- An invoice that arrives already late (imported, or back from a pause) gets only the most recent step that's due. The steps it missed are recorded as skipped.
- When the last step has gone and the invoice is still unpaid a week later, Billhook stops and lists it under "needs a phone call".

**Pauses**
- A **query** stops that invoice's reminders until someone resolves it, either leaving the invoice as it stands or crediting part of it.
- A **promise** pauses until 2 days after the promised date. If nothing arrives, the ladder picks up again. Promises over 60 days out are a payment plan, which a person records as a hold.
- **"We've already paid"** holds reminders until someone checks the bank.
- A **full payment** ends everything. A part payment doesn't: reminders carry on for the balance.

**Pay-now links.** Each reminder links to `/pay/<token>`, a page for that one invoice showing exactly what's still owed.
- With Stripe switched on, opening the link creates a fresh Checkout Session for the amount owed at that moment. Stripe sessions expire, so a session URL is never put in an email.
- The webhook is accepted only with a valid `Stripe-Signature`.

**Business or consumer.** The Late Payment of Commercial Debts (Interest) Act 1998 only covers business-to-business sales.
- For business customers, each invoice shows simple interest at 8% over the reference Bank Rate, from the day after the due date, plus the fixed £40, £70 or £100.
- For consumers, interest is never worked out, shown or mentioned. Customers imported without a type count as consumers.
- Reminders can mention interest only through `{late_payment_line}`. It is off by default. When on, it adds one neutral sentence for business customers and stays blank for consumers.

**The engine** is an event log.
- Invoices, reminders, replies, pauses, payments and credits are events.
- State is a fold over them, and the next reminder for each invoice is computed from that state rather than kept in a queue.
- The same code runs the demo, the simulation and the tests.

## Run it

```bash
pnpm install
pnpm dev                  # http://localhost:3000
pnpm typecheck && pnpm lint
pnpm test:unit
pnpm build && pnpm test:e2e
BASE_URL=https://billhook-invoice-chaser.vercel.app pnpm test:e2e   # against the live site
BASE_URL=https://billhook-invoice-chaser.vercel.app pnpm shots      # screenshots and Upwork images
```

**Stack**
- Next.js 16 (App Router, Cache Components) with React 19
- TypeScript (strict) and zod
- Tailwind CSS v4 with **Blueprint** 6 (`@blueprintjs/core`, in its own CSS cascade layer)
- Playwright with axe-core
- pnpm, deployed on Vercel

## Environment variables

The demo needs none.

| Variable | What it turns on |
|---|---|
| `BILLHOOK_ADMIN_TOKEN` | Required, as a Bearer token, by `/api/send` and `/api/stripe/checkout`, and as `?key=` by the Xero and QuickBooks connect routes |
| `BILLHOOK_VERIFIED_RECIPIENTS` | Comma-separated email addresses allowed to receive a real reminder. No other address can |
| `RESEND_API_KEY`, `BILLHOOK_EMAIL_FROM` (optional `BILLHOOK_REPLY_TO`) | Email through `/api/send` |
| `STRIPE_SECRET_KEY` | Checkout Sessions through `/api/stripe/checkout` |
| `STRIPE_WEBHOOK_SECRET` | The webhook `/api/stripe/webhook` and its signature check |
| `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET`, `XERO_REDIRECT_URI` | Read-only import from Xero |
| `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_REDIRECT_URI` (optional `QBO_ENVIRONMENT=production`) | Read-only import from QuickBooks Online (sandbox by default) |

`/api/health` reports which adapters are on. It returns only true or false, never a value.

## Adapters

| Adapter | Status |
|---|---|
| Resend email (`/api/send`) | Built, **unverified**: not tested against a live account |
| Stripe Checkout (`/api/stripe/checkout`) | Built, **unverified**: not tested against a Stripe account, test mode included. It is admin-only because the demo has no server-side invoice store. A real deployment would look the invoice up by the pay link's token and take the amount from its own records |
| Stripe webhook (`/api/stripe/webhook`) | Built, **unverified** against live Stripe traffic. The signature check is unit-tested against a header made by Stripe's official `stripe` package (23.4.0), and it refuses tampered bodies, wrong secrets and replays over 5 minutes old. With no database here it verifies and acknowledges. A deployment records the payment against the invoice number in the session metadata |
| Xero (`/api/xero/connect`, `/callback`) | Built, **unverified**: not run against a Xero app. OAuth 2.0 with granular read scopes (`accounting.invoices.read`, `accounting.contacts.read`). It fetches approved sales invoices still owed and returns a CSV for the importer. No tokens or invoices are stored |
| QuickBooks Online (`/api/quickbooks/connect`, `/callback`) | Built, **unverified**: not run against a QuickBooks company. It queries invoices with a balance (`minorversion=75`) and returns a CSV. Nothing is stored |
| Database, logins, scheduler | Not built. The demo keeps state in the browser and moves time only when you press the clock |

## Guardrails

- **No threats.** The tone check refuses any template or finished email that:
  - mentions court, legal action, decrees or CCJs, solicitors, bailiffs, sheriff officers, enforcement, debt collectors or debt recovery;
  - threatens a credit rating or a blacklist;
  - says "final warning", "last chance", "or else", "no choice" or "consequences".
  - The ladder won't save with any of these, and `/api/send` refuses them too.
- **Reminders stay service messages.** Offers, discounts, sales and "book your next" are refused. Under PECR, a reminder only escapes marketing rules while it stays free of marketing.
- **Every reminder can be paid.** A step must contain `{invoice_number}`, `{amount_due}` and `{pay_link}`, and every sent email must contain a way to pay.
- **Interest never reaches consumers**, whatever the ladder says. Billhook shows the business what could be claimed but never adds it.
- **Fictional contacts only.** In the demo, the importer refuses any email address not at example.com.
- **Real sends need the admin token, the email adapter, and a recipient on the verified list.**
- **Public endpoints are rate-limited**, in memory, per instance.
- **OAuth is guarded.** The flows use a random state in a short-lived HttpOnly cookie, checked with a timing-safe comparison.

## UK rules (notes, not legal advice)

Every rule below was checked against its source on 24 December 2026. The full list, with URLs, is on [/how-it-works](https://billhook-invoice-chaser.vercel.app/how-it-works#sources) and in `src/content/sources.ts`.

**Late Payment of Commercial Debts (Interest) Act 1998**
- Business to business only (s.2(1)).
- Simple interest (s.1) at 8% over the Bank of England's official dealing rate in force on 30 June (for interest starting July to December) or 31 December (for January to June). In Scotland this is SSI 2002/336 art. 4; elsewhere in the UK, SI 2002/1675 art. 4.
- GOV.UK divides the yearly rate by 365.
- Fixed sums (s.5A): £40 under £1,000, £70 under £10,000, £100 from £10,000. Reasonable recovery costs above that can also be claimed.
- Bank Rate history: 4.75% at 31 Dec 2024, 4.25% at 30 Jun 2025, 3.75% at 31 Dec 2025 and at 30 Jun 2026, and 4% now (raised 5 Nov 2026, held 17 Dec 2026). The next decision is on 4 Feb 2027, so the reference rate for January to June 2027 is 4%, giving 12%.
- The calculator refuses interest starting after 30 June 2027, because that rate isn't known yet.

**Commercial Payments Bill [HL]**
- Introduced 19 May 2026. It passed the Lords and had its Commons first reading on 21 October 2026. No Royal Assent yet.
- It would cap payment terms and stop contracts excluding statutory interest, and it keeps the rate and the fixed sums.
- Billhook needs no change if it passes as drafted.

**PECR.** The ICO treats payment reminders as service messages, not direct marketing, as long as they carry no promotion.

**Harassment of debtors**
- Administration of Justice Act 1970 s.40 makes harassment of debtors an offence in England and Wales. It doesn't extend to Scotland (s.54).
- Consumer practices are covered UK-wide by the Digital Markets, Competition and Consumers Act 2024.
- Billhook's no-threats rule applies everywhere, to everyone.

**Construction contracts**
- Many joinery and shopfitting invoices fall under the Housing Grants, Construction and Regeneration Act 1996 Part II. That brings a final date for payment, payment notices, and a pay less notice at least 7 days before the final date in Scotland (SSI 2011/371).
- Work on a home the customer lives in is excluded (s.106).
- Billhook chases the date you give it. It doesn't issue or check those notices.

## Limits

- The demo works in one browser only: no database, no login, no shared state and no real scheduler.
- Billhook doesn't read replies from a real inbox. In the demo you act as the customer; a deployment would need inbound email parsing.
- Sterling only. The importer rejects other currencies.
- Bank holidays cover Scotland for 2026 and 2027 only, and need updating each year from the GOV.UK feed.
- The interest calculator covers interest starting from 1 January 2025 to 30 June 2027.
- Simulated customers follow assumed rates. The run shows how the rules play out, not what a real business would collect.

## How the numbers were made

1. 32 customers (29 businesses, 3 homeowners) are generated from a fixed seed, with invoices issued from October 2026 onward. Six are written in by hand to tell specific stories:
   - Corrieburn Coffee: due on demo day.
   - Pettigrew & Shaw Opticians: 7 days late.
   - Fiona Baird: a homeowner, due soon.
   - Pennant Dental Studio: an open query.
   - Fenwick Row Lettings: a promise to pay.
   - Briar & Pine Interiors: the ladder finished unpaid.
2. On 5 January 2027, the invoices still unpaid are imported, as if from an aged-debtors CSV. Later invoices are added as they're raised.
3. Eight weeks run day by day through the real engine. What customers do next is a seeded random draw at the assumed rates in `RATES` (`src/engine/seed.ts`), listed on the dashboard. For example:
   - prompt payers pay within 4 days of a reminder 70% of the time, steady payers 45% and slow payers 20%;
   - 60% of those pay through the link;
   - a promise is kept 70% of the time.

The landing page and dashboard work their numbers out from that same run at build time and in the browser, with the formula beside each.

## Testing

### Unit tests: 23 passing

`pnpm test:unit` (Node's test runner via tsx) covers:
- send slots, including weekends, Good Friday, the 2nd of January holiday and the clocks changing;
- the ladder, including skipped steps, order, the 3-day gap and one email per customer per day;
- payments, full and part;
- queries and credits;
- promises, lapses and their date limits;
- the tone check, the promo check and `{late_payment_line}` for both customer types;
- ladder validation;
- CSV parsing and the sample file (9 imported, 5 rejected, 1 skipped as paid);
- statutory interest, including rate periods, fixed sums, worked examples, consumer refusal and out-of-range dates;
- the Xero and QuickBooks mappers;
- the Stripe signature check against the official library.

### Playwright: 36 passing locally and 36 passing live

Two projects, desktop Chrome at 1440×900 and Pixel 7, each running 18 tests:
- every public page loads with one h1, has no sideways scroll, has 44px tap targets and has no WCAG 2.2 AA violations (axe-core);
- Next send, the pay link, query and promise;
- the ladder refusing threats and promotions;
- interest shown for a business invoice but never a consumer one;
- the calculator;
- the CSV import;
- every API endpoint refusing without its keys.

Live run: `BASE_URL=https://billhook-invoice-chaser.vercel.app pnpm test:e2e`, 36 passed on 24 December 2026.

### Lighthouse (mobile, live site, 24 December 2026)

| Page | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
| / | 100 | 100 | 100 | 100 |
| /demo | 97 | 100 | 100 | 100 |
| /invoices | 96 | 100 | 100 | 100 |
| /outbox | 96 | 100 | 100 | 100 |
| /ladder | 97 | 100 | 100 | 100 |
| /import | 95 | 100 | 100 | 100 |
| /dashboard | 97 | 100 | 100 | 100 |
| /calculator | 100 | 100 | 100 | 100 |
| /how-it-works | 100 | 100 | 100 | 100 |

Lighthouse 13.7.0, mobile emulation with default throttling.
- LCP was 1.3 to 1.4 s and CLS was 0 on every page.
- The app pages lose a few points to total blocking time (190 to 240 ms): the eight-week sample history is replayed in the browser on first load.

## Name check

"Tallystick" was the working name, but it clashes in this space:
- tally-stick.com is a live e-invoicing product;
- Companies House lists TALLYSTICK FINANCIAL CONSULTING LTD and others.

**Billhook** (a hooked hedging blade) showed no clash on Companies House, on the web for invoicing or chasing software, or on GitHub, as checked 24 December 2026. Trade-mark registers weren't searched.

The sample business and story customers were checked the same way. "Corran Lettings" was dropped because it was too close to an existing Edinburgh property company.

---

Billhook is a Boolean Works product · [booleanworks.com](https://booleanworks.com)
