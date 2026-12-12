# StockAlert

A web-based inventory management application implementing the scope of `stock-doc.docx`: product registration, stock-in and stock-out transactions, inventory monitoring, user authentication, reports, and Simple Exponential Smoothing (SES) forecasts with reorder guidance.

Built with Next.js App Router, React, TypeScript, Material UI, PostgreSQL, node-postgres, Zod, and Recharts. Exact dependency versions are pinned in `package.json` and `package-lock.json`.

## Run locally

Requires Node.js 22+ and npm. Choose either bundled local PostgreSQL or Docker; do not run both on port 5433.

```sh
npm ci
cp .env.example .env
# Edit ADMIN_EMAIL, ADMIN_PASSWORD and database settings in .env.
# Use a password of at least 12 characters.
npm run db:local
```

Keep the database terminal running. In another terminal:

```sh
npm run db:migrate
npm run db:seed
npm run dev -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3000 and sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. The current workspace already has a generated local administrator password in that file. `.env` is excluded from Git.

The seed command adds 12 sample products and 60 days of synthetic stock-out history, with transactions labeled `Sample sale` and `Sample opening balance`. Seeding skips products if any already exist and does not reset existing credentials. For a clean installation with an administrator but no sample products, use `npm run db:seed -- --empty` on an empty database.

### Docker database alternative

```sh
docker compose up -d db
npm run db:migrate
npm run db:seed
npm run dev
```

Set `LOCAL_DB_PASSWORD` in `.env` and use the matching password in `DATABASE_URL`. The Compose database uses PostgreSQL 17. The optional development runner uses a bundled native PostgreSQL server and persists data in `.pgdata/`.

## Included workflows

- Responsive dashboard: stock value, product counts, low-stock alerts, movement chart, inventory health, and recent activity.
- Products: create, search, filter, edit, and archive products with zero stock. SKU uniqueness is enforced by the database. Opening balances produce an auditable stock-in record.
- Movements: record incoming/outgoing stock with reason, reference, actor, and resulting balance. Movement records are immutable; corrections use a compensating movement with an explanatory reason. Historical movement entry is deliberately not supported.
- Forecasts: product-level demand charts, daily demand, days of cover, reorder points, safety stock, target stock, and replenishment recommendations.
- Alerts: out of stock, below reorder threshold, and excess stock; recalculated on refresh and cleared by actual stock changes. These are in-app alerts, not email/SMS notifications.
- Reports: CSV inventory snapshots, full movement history with UTC date filters, and forecast evaluation exports. Spreadsheet formula-like strings are escaped.
- Users: administrator-managed accounts, roles, deactivation, and password resets. Access changes revoke sessions.
- Evaluation: rolling forecast error metrics, measured workspace processing time, and a short ease/usefulness survey. Actual inventory optimization improvements need a baseline study; the application does not claim unmeasured gains.

| Role          | Read and export | Products and movements | Users and settings |
| ------------- | --------------- | ---------------------- | ------------------ |
| Administrator | Yes             | Yes                    | Yes                |
| Manager       | Yes             | Yes                    | No                 |
| Viewer        | Yes             | No                     | No                 |

All roles can submit usability feedback. This implementation represents one organization per deployment. Procurement, supplier management, accounting, payroll, transport, and ERP features are excluded by the source document's stated scope.

## Forecast method and assumptions

The implementation in `src/lib/forecast.ts` uses:

```text
Next forecast = alpha × observed demand + (1 − alpha) × previous forecast
Safety stock = ceil(z × sample standard deviation of daily demand × sqrt(lead days))
Reorder point = max(minimum stock, ceil(daily forecast × lead days + safety stock))
Target stock = max(reorder point, ceil(daily forecast × (lead days + review days) + safety stock))
Suggested replenishment = max(0, target stock − current stock)
```

- Demand means total stock-out quantity per product per UTC calendar day. All outgoing movements contribute, including non-sale issues; use it where outgoing stock reasonably represents consumption.
- The registration day and current day are excluded because they may be incomplete. Missing days are zero-filled from the following day, capped at the most recent 90 complete days.
- The first observation initializes the SES level. At least seven complete days are required for predictive inventory thresholds. Before then, minimum stock provides the fallback.
- Defaults: alpha 0.30, review period 14 days, z 1.65. Lead time is configured per product. These are transparent implementation choices where the document does not prescribe parameters.
- SES gives a constant multi-step forecast. It is intended for stable demand and does not learn seasonal patterns or trends.
- Safety-stock calculations assume fixed lead time and use observed demand variability. They are planning guidance, not a service-level guarantee.
- Stock status: zero quantity is out of stock; quantity at/below reorder point is low; above 150% of target is overstock (only with enough history); otherwise healthy.
- MAE, RMSE and MAPE use one-step-ahead predictions made before observing each next day. MAPE excludes days with zero observed demand. These are rolling errors, not an independent held-out evaluation.
- Unfulfilled demand during stockouts is not recorded. Forecasts can therefore understate true demand after shortages.
- Stock units differ across products; dashboard totals count physical units and should not be interpreted as interchangeable goods.

## Integrity and access controls

Stock movements lock the product row and write balance plus audit record in one PostgreSQL transaction. Negative quantities/balances are rejected at both API and database layers. Client-generated request IDs provide idempotent movement retries, including concurrent retries. Archived products retain their history. Snapshot reads use repeatable-read transactions.

Passwords are salted and scrypt-hashed. Session tokens are random; only token hashes are stored in PostgreSQL. Cookies are HTTP-only, SameSite=Lax, and expire after seven days. Role checks apply on the server. Mutating API requests require a matching Origin; login attempts are throttled per account after 10 failures in a 15-minute window. SQL queries use bound parameters.

There is no public registration, external authentication, email delivery, or self-service password recovery. Administrators create accounts and reset passwords. Production deployments should additionally configure their reverse proxy's request limits and network protections.

## Checks

```sh
npm test                  # Forecast math, zero-demand cases, day boundaries, password verification
npm run typecheck
npm run build
npm run test:integration  # Requires database and running Next.js server
npm run test:browser      # Requires the app and installed Google Chrome
npm run format:check
```

The integration checks create and remove their own test products/users. They exercise authentication, origin checks, validation, concurrent withdrawals, idempotency, role enforcement, revocation, reports, feedback, and archiving. Browser tests exercise sign-in, product creation, stock movements, archiving, all screens, CSV download, and mobile navigation. Browser tests remove their temporary product and its movements after the run.

Set `TEST_BASE_URL` to test an alternative local port. Never run these tests against a production database.

## Deploy on Vercel from GitHub

Connect this GitHub repository to your Vercel project and choose the Next.js framework. The committed `vercel.json` sets the build command to `npm run vercel-build`. Vercel's Git integration deploys pushes to the configured production branch; other branches create previews. See [Vercel Git deployments](https://vercel.com/docs/git).

Set these in **Vercel → Project Settings → Environment Variables**, scoped to **Production**, before the first deployment:

| Variable                | Value / purpose                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`          | Your hosted PostgreSQL connection string, including the provider's required TLS settings. A pooled URL is recommended at runtime. `POSTGRES_URL` is also accepted. |
| `DATABASE_URL_UNPOOLED` | Optional direct connection string for migrations and seeding when your provider supplies one. `POSTGRES_URL_NON_POOLING` is also accepted.                         |
| `ADMIN_EMAIL`           | Initial administrator's email address.                                                                                                                             |
| `ADMIN_PASSWORD`        | Initial administrator's password, 12–128 characters. Set as a sensitive environment variable.                                                                      |
| `APP_ORIGIN`            | Exact public origin, e.g. `https://your-project.vercel.app`, with no trailing slash. Update this when using a custom domain.                                       |
| `COOKIE_SECURE`         | `true` for HTTPS on Vercel. Do not copy the local `false` setting.                                                                                                 |
| `SEED_SAMPLE_DATA`      | Defaults to `true`. Set `false` before the first deployment for an empty inventory with only the schema, settings, and administrator.                              |

Do not commit `.env` or put credentials in `vercel.json`. Vercel injects environment variables into the build and runtime; the deployment initializer does not require a local `.env` file. [Vercel environment variable documentation](https://vercel.com/docs/environment-variables).

After configuration, push to your production branch. Each production build:

1. Compiles and type-checks the Next.js application.
2. Applies unapplied SQL files from `db/`, in filename order, under a database lock. A migration checksum prevents silently changing an already-applied migration.
3. Creates an administrator only when no active administrator exists. Existing accounts and passwords are preserved. Bootstrap credentials may be removed after the first successful deployment.
4. With sample seeding enabled, adds the 12 sample products and 60 days of labeled sample history to a fresh inventory. A persistent seed marker prevents subsequent deployments from repopulating it, even after the sample products are deleted. Existing inventory is never overwritten.

Initialization failure fails the deployment. Repeated and concurrent deployments are safe to retry. Database changes happen after compilation but before Vercel promotes the deployment; a later deployment failure does not undo a completed migration. Future migrations must be backward compatible with the previously deployed app. Add a new numbered SQL file instead of editing an applied migration.

Preview deployments skip initialization by default. If a preview needs its own database, configure **separate Preview-scoped database credentials** and set `INIT_PREVIEW_DATABASE=true` in that environment, along with bootstrap credentials. Set its `APP_ORIGIN` to the origin you intend to use for that preview. Do not share production database credentials with preview branches. A preview without a database can display the public sign-in/About pages but cannot use authenticated workflows.

`npm run build` remains a regular local build without database writes. `npm run vercel-build` initializes only when `VERCEL_ENV=production` or an explicitly enabled preview is detected. Node.js 22 is pinned for deployment compatibility. The database must be reachable from Vercel and the initialization connection must have permissions to create/alter tables; the local `.pgdata/` directory is not deployed.

Run `npm run test:deployment` with local PostgreSQL running to verify bootstrap, retry, concurrency, preview guards, and preservation behavior. The checks use a temporary schema and remove it afterward; they refuse non-local database hosts.

## Other production hosts

Provision PostgreSQL, configure `DATABASE_URL`, `APP_ORIGIN`, and secure cookies, then run `npm run db:migrate` and `npm run db:seed -- --empty`. Build with `npm run build` and serve with `npm start`. Keep persistent database backups. A hosted database and the GitHub/Vercel project connection must be provided separately.

## Source guide

- `src/app/api/[...path]/route.ts`: authenticated HTTP API and validation.
- `src/lib/forecast.ts`: deterministic forecasting and demand preparation.
- `src/lib/data.ts`: consistent workspace snapshots and computed recommendations.
- `src/lib/auth.ts`, `password.ts`: sessions and password handling.
- `src/components/`: Material UI screens and dialogs.
- `db/001_initial.sql`: relational schema and constraints.
- `scripts/`: database initialization and sample data.
- `tests/`: unit, API integration, and browser checks.

The MUI/Next.js integration follows the official [MUI App Router guidance](https://mui.com/material-ui/integrations/nextjs/). Runtime conventions were checked against the installed Next.js documentation.
