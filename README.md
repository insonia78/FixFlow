# FixFlow

React equipment maintenance application backed by Supabase Auth, Postgres, Storage, and Realtime. Records are real, workspace-scoped data; there is no sample data.

## Setup

1. Install Node.js 20.19+ or 22.12+ and run `npm install`.
2. For the linked project, run `supabase db push --linked --dry-run`, inspect the pending migrations, then run `supabase db push --linked`. The FixFlow migrations are `supabase/migrations/20261129222000_fixflow.sql` and `supabase/migrations/20261129222500_fixflow_function_grants.sql`. They create tables, row-level policies, a private storage bucket, and Realtime publication entries, restrict anonymous function execution, and reload the API schema cache. Recovered older migrations belong to the linked project's existing application; do not replay them against a different project. For a new standalone project, run only the two FixFlow migrations in its SQL Editor, in order. If you already installed the earlier FixFlow schema manually, do not reapply the initial migration: verify the schema, apply `supabase/hardening.sql` only if needed, and mark the initial FixFlow migration applied using `supabase migration repair --status applied 20261129222000`. Then apply the function-grants migration.
3. Copy `.env.example` to `.env.local` and provide the project URL and **publishable** (or legacy anon) key. Never put a service-role key, secret key, or database password in frontend variables.
4. Configure Supabase Auth: enable email/password sign-in, set a minimum password length of at least 8, and add your local and deployed app URLs to the allowed redirect URLs. Sign-up and choosing a new password both require matching password confirmation. Email confirmation and password-reset emails depend on your project's Auth and email configuration.
5. Run `npm run dev`, then open the printed URL. Run `npm run build` for a production build and serve `dist` from an HTTPS host with SPA fallback to `index.html`.

The Supabase client uses HTTPS, so it does not need a direct IPv4 database connection.

## Use

- Sign up, confirm your email if required, and create a workspace. The creator is its owner. An owner can add an existing signed-up account by email under Team and assign a role; added users can switch workspaces from the sidebar.
- Owners and managers add equipment and update its status. Open an asset to download its QR code. A QR code points to the app origin where it was generated; use the deployed HTTPS origin for codes intended for phones or other devices. A scanner must sign in as a member of the workspace.
- Owners, managers, technicians, and reporters can report an issue. Owners and managers convert a report to a work order, assign it, and set a due date. Assigned technicians can record notes, time, parts, attachments, and status. Completed orders appear in equipment history and analytics.
- Attachments are stored in a private bucket with workspace access; opening an attachment uses a short-lived signed URL. Each form accepts one file per save, up to 10 MB.
- Equipment locations link to an OpenStreetMap search when selected. The location is sent to OpenStreetMap only when the link is opened.
- Parts inventory is manually maintained; recording parts on a work order does not automatically deduct stock. Work order due dates are scheduling fields, not recurring preventive-maintenance schedules.
- The service worker caches the application shell for repeat visits, but data access, sign-in, edits, and Realtime require an internet connection. There is no offline edit queue.

All five roles and workspace boundaries are enforced by database policies and functions. Owners and managers manage equipment, orders, and inventory; only owners add or change team member roles. Reporters can submit reports; viewers have read-only access. Assigned technicians can update their own work orders. The application subscribes to workspace changes through Supabase Realtime; refresh if your network connection interrupts a live update.

## Verification

Run `npm run test:unit` for Vitest unit tests, `npm run test:e2e` for Playwright browser tests, or `npm test` for both. Playwright starts the Vite app with test-only Supabase settings, so the browser tests do not require a live project. CI runs both test suites and a production build. A complete integration check requires a configured Supabase project and authenticated accounts: create an asset, submit a report, convert and assign it, complete the work order, then refresh and inspect its history and analytics. Also test each role and cross-workspace access with separate accounts.
