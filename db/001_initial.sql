CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE,
 password_hash text NOT NULL, role text NOT NULL CHECK (role IN ('admin','manager','viewer')),
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS login_attempts (email text PRIMARY KEY, failures integer NOT NULL DEFAULT 0, window_start timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS settings (
 id integer PRIMARY KEY CHECK (id=1), organization text NOT NULL DEFAULT 'StockAlert workspace',
 alpha double precision NOT NULL DEFAULT 0.3 CHECK(alpha > 0 AND alpha <= 1),
 review_days integer NOT NULL DEFAULT 14 CHECK(review_days BETWEEN 1 AND 90),
 service_z double precision NOT NULL DEFAULT 1.65 CHECK(service_z BETWEEN 0 AND 3)
);
INSERT INTO settings(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS products (
 id uuid PRIMARY KEY, name text NOT NULL, sku text NOT NULL UNIQUE, category text NOT NULL,
 unit text NOT NULL DEFAULT 'units', unit_cost numeric(14,2) NOT NULL DEFAULT 0 CHECK(unit_cost>=0),
 quantity integer NOT NULL DEFAULT 0 CHECK(quantity>=0), reorder_level integer NOT NULL DEFAULT 10 CHECK(reorder_level>=0),
 lead_days integer NOT NULL DEFAULT 7 CHECK(lead_days BETWEEN 1 AND 90),
 archived boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS movements (
 id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES products(id),
 type text NOT NULL CHECK(type IN ('IN','OUT')), quantity integer NOT NULL CHECK(quantity>0),
 balance_after integer NOT NULL CHECK(balance_after>=0), reason text NOT NULL,
 reference text NOT NULL DEFAULT '', user_id uuid NOT NULL REFERENCES users(id),
 occurred_at timestamptz NOT NULL DEFAULT now(), request_id uuid NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS movement_product_date ON movements(product_id,occurred_at);
CREATE TABLE IF NOT EXISTS feedback (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id),
 ease integer NOT NULL CHECK(ease BETWEEN 1 AND 5), usefulness integer NOT NULL CHECK(usefulness BETWEEN 1 AND 5),
 comments text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
