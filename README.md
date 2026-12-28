# DetailFlow

DetailFlow is an operations workspace for automotive detailing, PPF, ceramic coating and wrapping studios. It combines studio scheduling, customer and vehicle records, quotes, work orders, inspections, payments and warranty certificates.

## Architecture and implementation

Next.js App Router renders the studio and public pages. TypeScript server actions validate requests and use the signed-in user's Supabase session for studio data. PostgreSQL uses Row Level Security, composite tenant keys and role-aware functions. Scheduling conflicts, quote conversion, payment retries, employee limits and notification claims are handled in database transactions. Supabase Storage keeps customer files private and issues short-lived download URLs. The UI uses Tailwind, shadcn components and Recharts.

| Workspace | Workflow |
| --- | --- |
| Overview | Revenue, completed work, balances, appointment agenda and warranty deadlines |
| Customers and Vehicles | Customer profiles, files, service history, data export and deletion |
| Calendar and Booking requests | Daily, weekly and monthly schedules, staff assignment, drag-and-drop and public requests |
| Services | Studio catalog, prices, durations, material costs, VAT and packages |
| Quotes and Work orders | Customer approval, itemized PDFs, work orders and payment records |
| Warranties and Inspections | QR certificates, vehicle condition reports, damage markers, photos and signatures |
| Team and Settings | Role-based invitations, shifts, studio branding, booking and notification preferences |
| Analytics and Billing | Location and staff reporting, trials, plan entitlements and Stripe subscriptions |

The first phase established the tenant model and commercial studio workflows. The second added public booking, check-in/check-out, the customer portal and notification outbox. The third added subscriptions, multiple locations and advanced analytics. Regional formatting supports English, Romanian and German. The shared navigation and dashboard use locale dictionaries that can be extended to the remaining screens.

## Local development

Install Node.js 22, Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```sh
npm ci
supabase start
cp .env.example .env.local
```

Set the Supabase variables from `supabase status`. Then run `npm run dev`, create an account and set up a studio. If email confirmation is enabled, use the local mail inbox listed by the CLI. Use `supabase migration up` to apply new migrations when the local stack is already running. `supabase db reset` recreates local data and applies all migrations from scratch.

### Environment variables

| Variable | Use |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase project URL and publishable client key |
| `APP_URL` | Application origin used for authentication callbacks, customer links and QR certificates |
| `SUPABASE_SECRET_KEY` | Server-only Supabase key for restricted public workflows, rate limiting, notification jobs and Stripe synchronization |
| `RATE_LIMIT_SALT` | Optional private salt for rate-limit subjects. Defaults to the server key |
| `RESEND_API_KEY`, `EMAIL_FROM` | Server email credentials and a sender from a verified Resend domain |
| `CRON_SECRET` | Bearer token for the notification worker |
| `STRIPE_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe environment and server secrets. Development uses `test` |
| `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PROFESSIONAL`, `STRIPE_PRICE_BUSINESS` | Recurring EUR prices for the three monthly plans |
| `DETAILFLOW_DEMO_MODE`, `DEMO_EMAIL`, `DEMO_PASSWORD` | Enable the shared Apex studio on a dedicated demo deployment |

Store private values in the environment. The two variables prefixed with `NEXT_PUBLIC_` are the only keys required by client-facing code.

## Testing

```sh
npm run typecheck
npm test
supabase test db
npx playwright install chromium
npm run test:e2e
npm run build
```

The PostgreSQL tests cover tenant isolation, role restrictions, scheduling conflicts, quote approval, payment retries, notifications and plan entitlements. Run the browser test with local Supabase and local email confirmation disabled. It creates a separate studio and exercises CRM, private files, scheduling, quote approval, payment, warranty verification, inspections, booking, the portal and customer data deletion. Set `PLAYWRIGHT_BASE_URL` if an application server is already running.

## Deployment

1. Create a Supabase project, link it with `supabase link --project-ref <ref>`, then apply migrations with `supabase db push`.
2. Import the GitHub repository into Vercel with Node.js 22. Set the application and Supabase variables for the target environment.
3. Configure the Supabase Auth site URL for that environment and authorize its `/auth/callback` redirect. Validate sign-in and the confirmation email in the deployment.
4. Configure billing and notifications using the sections below. Apply a separate Supabase project and environment variables for the demo.

### Stripe subscriptions

Create recurring monthly EUR prices for Starter (€19), Professional (€39) and Business (€79) in [Stripe test mode](https://docs.stripe.com/testing) during development. Enable the Stripe customer billing portal. Configure `/api/stripe/webhook` with checkout session expiration and customer subscription creation, update, deletion, pause and resume events. The application verifies the webhook signature and synchronizes subscription access server-side. The studio receives a 14-day trial at setup.

### Notifications

Verify the sending domain in [Resend](https://resend.com/docs/dashboard/domains/introduction) and enable the desired events in Business settings. The scheduler calls `GET /api/cron/notifications` with `Authorization: Bearer <CRON_SECRET>`. The provided hourly schedule runs on a Vercel plan that supports hourly jobs. Studios can review queued, delivered, failed and suppressed notifications from Settings. The delivery interface can accept SMS and WhatsApp adapters. [Vercel cron setup](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)

### Apex demo

On a dedicated demo project, apply the migrations, set `DETAILFLOW_DEMO_MODE=true`, and enter the Apex sign-in credentials and that project's server key in the environment. Run `npm run seed:demo` against the demo environment. Open **Explore Apex demo** on the sign-in page. Demo visitors share the fictional studio and delivery is suppressed. The starter data includes 25 customers, 35 vehicles, 50 appointments, 15 services, 20 work orders, 10 active warranties, three employees and historical payments.
