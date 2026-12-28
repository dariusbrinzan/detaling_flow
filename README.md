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
| Wrap simulator | Photo-based vinyl and chrome previews, make/model/year selection, before/after comparison and image export |
| Quotes and Work orders | Customer approval, itemized PDFs, work orders and payment records |
| Warranties and Inspections | QR certificates, vehicle condition reports, damage markers, photos and signatures |
| Team and Settings | Role-based invitations, shifts, studio branding, booking and notification preferences |
| Analytics and Billing | Location and staff reporting, trials, plan entitlements and Stripe subscriptions |

The first phase established the tenant model and commercial studio workflows. The second added public booking, check-in/check-out, the customer portal and notification outbox. The third added subscriptions, multiple locations and advanced analytics. Use the EN/RO button to change the interface language on the studio and public pages. The language preference is saved in the browser. Studio settings still control regional date and currency formatting.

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
| `OPENAI_API_KEY`, `OPENAI_SIMULATOR_MODEL` | Optional automatic photo rendering for signed-in studio users. The browser simulator works without these |
| `DETAILFLOW_DEMO_MODE`, `DEMO_EMAIL`, `DEMO_PASSWORD` | Enable the shared Apex studio on a dedicated demo deployment |

Store private values in the environment. The two variables prefixed with `NEXT_PUBLIC_` are the only keys required by client-facing code.

## Wrap simulator

Open `/simulator` for the public simulator. Studio users can also open it from the workspace or a vehicle profile. Upload a clear JPEG, PNG or WebP of the actual vehicle. For a live browser preview, trace the body panels or the chrome trim and then choose a color and finish. The demo has pre-traced regions. The before/after slider compares the edits with the source photograph. Available materials are gloss, satin and matte, with a custom color for the body and black finishes for chrome delete.

The browser-based preview uses the original photo's tones and reflections and keeps the file on the device. Finishes are visual estimates. The vinyl sample and real lighting determine the installed appearance. An optional automatic rendering button is available after signing in if the OpenAI key is configured. Pressing that button sends the selected photograph to OpenAI. The render is returned to the browser. Uploaded photos and renders are not saved to studio storage by the simulator. The demo does not call the image editing API. [OpenAI Image API](https://developers.openai.com/api/docs/guides/image-generation)

### Catalog sources

The offline snapshot contains 922 makes and 8,112 models. The catalog combines [NHTSA vPIC](https://vpic.nhtsa.dot.gov/api/) with UK [Department for Transport and DVLA vehicle licensing data](https://www.gov.uk/government/statistical-data-sets/vehicle-licensing-statistics-data-files). It reflects the market coverage and registration names of those sources. The year suggestions are observed registration records. You can enter a missing make, model, or year manually. Run `python3 scripts/refresh-vehicle-catalog.py` to rebuild from the two sources. The UK data contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

### Demo photo

The sample is [studio-sedan.webp](public/simulator/studio-sedan.webp), generated with built-in ImageGen. The prompt was:

> product-mockup. Make one photorealistic 3:2 landscape automotive studio photograph for a web-based vinyl wrap and chrome-delete simulator. A fictional contemporary silver-gray European sport sedan (generic, no visible branding, no front or rear license plate, no model badges), front left three-quarter angle, car facing the left. The complete car fills the middle 80% of the width, with comfortable room around the entire bumper and wheels. Show the driver's side windows and the front grille. Clearly visible thin polished silver chrome window surrounds and a chrome outline around the grille. Uncluttered neutral charcoal light-gray photography studio with realistic broad softbox highlights reflecting in the body and trim. Sharp clean panel contours and realistic materials. Dark glass, dark tires, clear neutral headlights. Static camera at about hood height. One continuous photo. No text, overlays, split-screen, frames, people, floor graphics or extra vehicles.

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
