# Billhook: Upwork portfolio entry

## Project title (≤70)
Billhook: Invoice Chasing with Pay-now Links and Late Payment Interest

## Your role (≤100)
Designed and built it end to end: reminder engine, pay links, CSV import, interest calculator

## Project description (≤600)
Invoice chasing for a Glasgow joinery. Import an aged-debtors CSV, and Billhook emails each customer a polite reminder ladder, from 3 days before the due date to 30 days late, with a pay-now link for that one invoice. A query or promise to pay pauses that invoice at once. Working days only, one email per customer per day. Business customers get statutory late-payment interest worked out; consumers never see it. Threats and promotions are refused. Next.js 16, Blueprint, Stripe, Resend, Xero and QuickBooks adapters, 23 unit and 36 Playwright tests.

## Skills (5)
1. Next.js
2. TypeScript
3. Stripe
4. Automation
5. Accounts Receivable Management

## Shorter description (≤300)
Polite invoice reminders with a pay-now link in every email, for a UK joinery. A query or promise pauses the chasing at once. Statutory late-payment interest is worked out for business customers only, and the dashboard shows aged debt and days sales outstanding.

## Links
- Live: https://billhook-invoice-chaser.vercel.app
- Code: https://github.com/boolean-works/billhook-invoice-chaser

## Images (1600×1200, upload in this order)
1. `01-cover.png`: headline, Monday's sent reminders and an invoice's history
2. `02-outbox.png`: the outbox after the 10:00 send, with a customer's query pausing their invoice
3. `03-ladder.png`: the reminder ladder refusing a template that mentions a debt collector
4. `04-interest.png`: a business customer's invoice with statutory interest and the fixed sum worked out
5. `05-import.png`: the CSV import rejecting broken rows with reasons
6. `06-mobile.png`: the outbox, the customer's pay page and an invoice on a phone
7. `07-dashboard.png`: owed, days sales outstanding, collected and median days late, each with its formula

Note: Tollcraig Joinery & Shopfitting is a fictional sample business, not a client. Its customers and invoices are generated, and the 8-week history is simulated (scripted customers making seeded random choices) through the real engine; every page says so. Nothing is sent: reminders go to an on-screen outbox and the pay page is a sandbox.
