# time_registration

Shop staff clock in by tapping an NFC tag with their phone. Next.js on Vercel, Supabase for Postgres and login, NTAG 424 DNA tags. The interface is in Dutch.

## How it works

- **Events are append-only.** The database refuses updates and deletes, also for the server key. A correction is a new event with `replaces_id`; cancelling is the same with `voided`. Shifts and totals are calculated in `src/lib/shifts.ts`.
- **A tap** opens `/t?e=…&c=…`. The server checks the signature (`src/lib/sdm.ts`), and the database only accepts a counter higher than the last one. That opens a two-minute window for one action.
- **Without a tag**, employees clock with buttons in the app. The boss can require the tag on the Instellingen page. Each event records which way was used.
- **Login** is e-mail and password. The boss makes an invite link, and the employee picks a password with it. A new link also resets a forgotten password. "Telefoon kwijt" on the employee page signs out all devices.
- **The platform owner** sees all companies on `/platform`: counts and contact persons, never hours. New companies and stopping a company happen there. Give an account access with `npm run platform-admin -- <e-mail>`.
- **Row-level security** filters every table by company. The schema and all rules are in `supabase/migrations`.
- **Every night at 22:00** (`src/lib/nightly.ts`): mail people who are still clocked in, retry the Google Sheet and add a backup to each connected Drive.

## Run it locally

Needs Node 22+ and Docker.

```sh
npm install
npm run db:start
cp .env.example .env.local   # fill in from: npx supabase status
npm run db:reset
npm run setup -- "Company" "Store" "Admin name"   # prints the admin's invite link
npm run dev
```

With `ENABLE_TEST_TAP=true` the Instellingen page shows a fixed link per store that works without a special tag. `npm run tap -- <uid> <counter>` prints the exact link a real tag would give.

`npm test` needs the local database and never touches the one in `.env.local`. `npm run typecheck` checks types.

## Tags

**Plain NFC tags, for testing:** set `ENABLE_TEST_TAP=true` and write the link from the Instellingen page on the tag, for example with the NFC Tools app. Anyone who saves that link can clock in from anywhere, so turn it off for real use.

**NTAG 424 DNA, for real use:**

1. Generate `NTAG_META_KEY` and `NTAG_FILE_KEY`. Keep a copy: without them the tags must be reprogrammed.
2. Program each tag with Secure Dynamic Messaging in AES mode: UID and read counter mirrored as encrypted PICCData, and a CMAC over an empty input. URL: `https://<domain>/t?e=<32 zeros>&c=<16 zeros>`, with PICCData at `e` and the CMAC at `c`.
3. Put the meta key in the slot for SDMMetaRead and the file key in the slot for SDMFileRead. Replace the tag's other factory keys too.
4. Add the tag's UID on the Instellingen page.

Known limit: someone in the store can read a tag, not open the link, and use it later, as long as nobody has tapped that tag since.

## Google and mail (optional)

The boss connects their own Drive on the Instellingen page. The app makes a folder there with a sheet and a backup per night, and can only reach files it made itself. Connecting again makes a new sheet with the full history. To enable the button once for the whole app:

1. Make a project in the [Google Cloud console](https://console.cloud.google.com) and enable the Google Drive API and the Google Sheets API.
2. Set up the consent screen for external users with the scopes `openid`, `email` and `drive.file`, and publish it. In testing mode Google ends each connection after 7 days.
3. Create an OAuth client of type "Web application" with redirect URI `https://<domain>/beheer/google/callback`.
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and redeploy.

A sheet row can appear twice if Google's confirmation got lost; the first column is the event id.

- **Restore:** `npm run restore -- <file>` into a database without that company, then `npm run invite -- "<admin name>"`. `npm run backup` makes a file by hand.
- **Reminders:** set `RESEND_API_KEY` and `MAIL_FROM`.

## Choices still open

- Breaks are subtracted from worked time and shown separately, so paid breaks can still be added in payroll.
- Activities are not built.
- Reminders go by e-mail.
- A shift without a stop counts as forgotten after 16 hours and as 0 hours until it is corrected.

## Deploy

`npx supabase db push` for the schema, then `npx vercel deploy --prod`. The variables from `.env.example` are set in Vercel. Scripts such as `npm run setup` use `.env.local`; for the online database run them with `npx tsx --env-file=<file> scripts/setup.ts`.
