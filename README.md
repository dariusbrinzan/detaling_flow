# DetailFlow

DetailFlow is a workspace for automotive detailing studios. It brings customers, vehicles, scheduling, job paperwork and warranty history together around the vehicle.

## Architecture and implementation plan

Next.js App Router renders workspace pages on Vercel. TypeScript server actions validate requests and use the signed-in user's Supabase session for database access. PostgreSQL enforces workspace membership with Row Level Security and checks that related records belong to the same studio. Supabase Auth manages identity. Supabase Storage keeps customer files private and issues short-lived download URLs. The UI uses Tailwind, shadcn components and Recharts.

| Workspace navigation | Workflow |
| --- | --- |
| Overview | Revenue, workload, payments, warranty deadlines and studio activity |
| Customers and Vehicles | Customer profiles, documents and vehicle service history |
| Calendar | Appointments, staff assignments and scheduling |
| Services | Studio catalog, pricing, duration and packages |
| Quotes and Work orders | Customer approval, job conversion and payments |
| Warranties | Certificates, verification and maintenance |
| Inspections | Check-in, condition reports and check-out |
| Team and Settings | Staff, permissions, branding, booking and notifications |
| Billing | Plan, trial and subscription |

Public pages serve booking requests, quote approval, warranty verification and the customer portal. Individual links grant only the intended action or view and can expire or be revoked. The demo runs in an isolated Supabase project with fictional records and disabled delivery.

1. Establish the data model, authentication, workspace authorization and navigation.
2. Deliver the commercial MVP around the dashboard, CRM, vehicles, calendar, service catalog, quotes, work orders and warranties. Verify core workflows and tenant boundaries.
3. Add inspections, portal, booking and asynchronous notifications.
4. Add subscription billing, analytics and multiple locations.

## Database

The first migration defines studios, memberships, locations, customers, vehicles, services, appointments, quotes, work orders and warranties. Monetary amounts use integer minor units. Appointments store timestamps with time zone. Business dates such as installation and expiry use calendar dates. Composite keys enforce studio ownership at relationships, and exclusion constraints protect employee scheduling during concurrent updates.

Use the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) and Docker to start the local database with `supabase start`. Apply migrations and reset local data with `supabase db reset`.

## Local development

Install Node.js 22, Docker and the Supabase CLI.

```sh
npm ci
supabase start
cp .env.example .env.local
```

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `supabase status`. Set `APP_URL` to the browser's application origin. Start Next.js with `npm run dev`, create an account, and confirm the email using the local mail inbox listed by the CLI. Then create a studio.

## Deployment

Create a Supabase project, link it with `supabase link --project-ref <ref>`, then apply migrations with `supabase db push`. Import the GitHub repository into Vercel and set the variables in `.env.example`. In Supabase Auth, set the deployed app as the site URL and authorize its `/auth/callback` redirect. Deploy from `main`.

## Verification

Run `npm run typecheck` and `npm run build` with Node.js 22.

Run `supabase test db` with the local stack running to verify onboarding, tenant isolation, role restrictions and the CRM audit trail.

Run `npm test` for calendar and time-zone behavior. Install Chromium with `npx playwright install chromium` and run `npm run test:e2e` with local Supabase running and email confirmations disabled in that local project. The browser test creates its own workspace and exercises registration, CRM, private photo storage, scheduling, quote approval, payment, PDFs and public warranty verification.

## Apex demo

Use a dedicated Supabase project for a hosted demo. Apply the same migrations, set `DETAILFLOW_DEMO_MODE=true`, and fill in `DEMO_EMAIL`, `DEMO_PASSWORD` and the server-only `SUPABASE_SECRET_KEY` in that demo deployment. Run `npm run seed:demo` with the demo project's settings in the local environment file. The seed can run again safely against the same Apex workspace. Open **Explore Apex demo** on the sign-in page. Demo visitors share the fictional studio.
