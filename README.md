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
| Wrap simulator | Model-specific wrap, PPF and chrome delete previews with before/after comparison and image export |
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
| `VEHICLE_3D_CATALOG_URL` | Optional HTTPS manifest for licensed, editable GLB models in the film configurator |
| `JFNETWORK_VIEWER_URL` | Optional public HTTPS URL for the jfnetwork viewer supplied for your deployment |
| `DETAILFLOW_DEMO_MODE`, `DEMO_EMAIL`, `DEMO_PASSWORD` | Enable the shared Apex studio on a dedicated demo deployment |

Store private values in the environment. The two variables prefixed with `NEXT_PUBLIC_` are the only keys required by client-facing code.

## Wrap simulator

The **3D vehicle catalog** tab can display the [jfnetwork viewer](https://www.jfnet.de/en/3d-car-images) on the public and studio simulator pages. Configure `JFNETWORK_VIEWER_URL` with the public embed URL issued for your deployment. jfnetwork agrees the usage rights and viewer capabilities with each customer. With no embed URL set, the catalog tab links to the provider's [public demo](https://3d.jfnet.de/oe-cars). Vehicle records and film selections remain in DetailFlow. The 3D catalog viewer supports the provider's factory colors.

**Wrap your photo** opens the photo editor. Upload a JPEG, PNG, WebP or AVIF photo of the vehicle. Click visible panels to select them with MobileSAM, then refine the mask with the brush or eraser. The image is processed in the browser. The browser downloads [MobileSAM model files](https://huggingface.co/Acly/MobileSAM) and the [ONNX Runtime](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) on the first assisted selection. The brush works without downloading the model. Wrap, PPF and chrome delete each have an independent selection. Switch film type to add or edit its area while keeping the other films visible.

**Import 3D model** opens a self-contained GLB (up to 64 MB) locally in the browser. The viewer supports standard, Meshopt and Draco geometry. Click a mesh or choose one in the list, then assign its film surface. Use a vehicle model with separate geometry for the body, windows, lights, tires and trim. Assign individual hood, front bumper and fender meshes to enable partial PPF. Imported files and assignments stay in the current editor. Export the preview as a PNG.

**Ready-to-wrap models** opens the catalog of assets with preconfigured panels. Shared configurations and matching studio vehicle profiles open this view directly. Other vehicle profiles open the photo editor.

Select the vehicle, then choose a wrap, PPF or chrome delete product from 3M, Avery Dennison or XPEL. The preview controls compare the original vehicle with the combined film configuration. Wrap, PPF and chrome delete can be selected and removed independently. Clear PPF keeps the color underneath and changes its finish. Clients can copy a link with all products and coverage options or export the view as a PNG. A linked vehicle profile opens its matching preview when supported.

The catalog uses model-specific visual assets and coverage maps. The Mercedes GLC and Dacia Duster use two registered photographs with body panel masks. The BMW M4 has an interactive 3D view with a separate body paint material. Chrome delete is available for the mapped trim on the GLC. The screen preview estimates the product's color and finish under the lighting of the photograph or 3D scene.

| Vehicle | Source assets |
| --- | --- |
| Mercedes-Benz GLC 220 d 4MATIC Core (X254) | [Front](https://commons.wikimedia.org/wiki/File:Mercedes-Benz_GLC_220_d_4MATIC_Core_(X254)_front.jpg) and [rear](https://commons.wikimedia.org/wiki/File:Mercedes-Benz_GLC_220_d_4MATIC_Core_(X254)_rear.jpg), CC0 |
| Dacia Duster III | [Front](https://commons.wikimedia.org/wiki/File:2024_Dacia_Duster_front.jpg) and [rear](https://commons.wikimedia.org/wiki/File:2024_Dacia_Duster_rear.jpg) by Corvettec6r, CC BY 4.0 |
| BMW M4 Competition (G82) | [3D asset by SRT Performance™](https://github.com/lukaizj/car-mod-saas/blob/main/public/models/ATTRIBUTION.md), CC BY 4.0 |
| Porsche 911 Turbo (930), 1975 | [3D asset by Lionsharp Studios / Karol Miklas](https://sketchfab.com/3d-models/free-1975-porsche-911-930-turbo-8568d9d14a994b9cae59499f0dbed21e), CC BY 4.0, adapted with optimized textures and mesh compression |
| Fiat Punto GT (176), 1995 | [3D asset by Lionsharp Studios / Karol Miklas](https://sketchfab.com/3d-models/free-1995-fiat-punto-gt-48db6facb4b64e99b60f36b8c01185e1), CC BY 4.0, adapted with optimized textures and mesh compression |
| Nissan Micra (K14), 2017 | [3D asset by Nissan France](https://sketchfab.com/3d-models/nissan-micra-66aa00a8fd2c44498d1541c399df3673), CC BY 4.0, adapted with separate front panels and grille trim, converted materials and optimized textures |
| Mercedes-Benz Sprinter (W906), 2006 | [3D asset by Max](https://sketchfab.com/3d-models/mercedes-benz-sprinter-2006-f69de1315bb049c8946d57f6006acd73), CC BY 4.0, adapted with converted materials and optimized textures |
| Tesla Model 3, pre-facelift | [3D asset by wintrez](https://sketchfab.com/3d-models/tesla-m3-model-3a602469d7874d1397efa67182198705), CC BY 4.0, adapted with converted materials and optimized textures |

The editable 3D catalog reads bundled models from [`lib/simulator/mesh-vehicles.json`](lib/simulator/mesh-vehicles.json). An additional version 1 catalog can be served over HTTPS using `VEHICLE_3D_CATALOG_URL`. Its shape is `{"version":1,"vehicles":[...]}` and the bundled file shows complete model entries. Use stable IDs and self-contained GLBs with distinct materials for film surfaces. The GLB host must allow browser reads from the DetailFlow origin. Models are loaded when selected.

In `surfaces`, use `body` for paint shared across the car, named panels such as `hood`, `frontBumper` and `frontFenders` for partial PPF, and `chrome` for dedicated exterior trim. Values are exact GLB material names. Keep glass, lights, tires and wheels on separate materials. Include the asset's author, original source and license in `credit`. An asset with unresolved material names is shown as unavailable. The bundled catalog stays available if the remote manifest cannot be loaded.

Vehicle registration and attribution live in `lib/simulator/catalog.ts`. Product codes and manufacturer specifications are in `lib/simulator/films.ts`.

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
