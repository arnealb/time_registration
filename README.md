# time_registration

Shop staff clock in by tapping an NFC tag with their phone. Next.js on Vercel, Supabase for Postgres and login, NTAG 424 DNA tags. The interface is in Dutch.

## How it works

- **Events are append-only.** The database refuses updates and deletes, also for the server key. A correction is a new event with `replaces_id`; cancelling is the same with `voided`. Shifts and totals are calculated in `src/lib/shifts.ts`.
- **A tap** opens `/t?e=…&c=…`. The server checks the signature (`src/lib/sdm.ts`), and the database only accepts a counter higher than the last one. That opens a two-minute window for one action.
- **Login** is an invite link per device, without passwords. "Telefoon kwijt" on the employee page signs out all devices.
- **Row-level security** filters every table by company. The schema and all rules are in `supabase/migrations`.
- **Every night at 22:00** (`src/lib/nightly.ts`): retry the Google Sheet, mail people who are still clocked in, back up to Drive.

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

With `ENABLE_TEST_TAP=true` the Winkels page has a link that simulates a tap. `npm run tap -- <uid> <counter>` prints the exact link a real tag would give.

`npm test` needs the local database and never touches the one in `.env.local`. `npm run typecheck` checks types.

## Tags

1. Generate `NTAG_META_KEY` and `NTAG_FILE_KEY`. Keep a copy: without them the tags must be reprogrammed.
2. Program each tag with Secure Dynamic Messaging in AES mode: UID and read counter mirrored as encrypted PICCData, and a CMAC over an empty input. URL: `https://<domain>/t?e=<32 zeros>&c=<16 zeros>`, with PICCData at `e` and the CMAC at `c`.
3. Put the meta key in the slot for SDMMetaRead and the file key in the slot for SDMFileRead. Replace the tag's other factory keys too.
4. Add the tag's UID on the Winkels page.

Known limit: someone in the store can read a tag, not open the link, and use it later, as long as nobody has tapped that tag since.

## Google and mail (optional)

- **Sheet:** create a service account, set `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY`, share the sheet with that address as editor, and paste its link on the Winkels page. A row can appear twice if the confirmation got lost; the first column is the event id.
- **Backup:** upload any `backup.json` to Drive, share it with the service account as editor, and set `BACKUP_FILE_ID`. Each night adds a new revision. Drive drops old revisions after about 30 days, so keep a copy now and then.
- **Restore:** `npm run restore -- <file>` into an empty database, then `npm run invite -- "<admin name>"`. `npm run backup` makes a file by hand.
- **Reminders:** set `RESEND_API_KEY` and `MAIL_FROM`.

## Choices still open

- Breaks are subtracted from worked time and shown separately, so paid breaks can still be added in payroll.
- Activities are not built.
- Reminders go by e-mail.
- A shift without a stop counts as forgotten after 16 hours and as 0 hours until it is corrected.
