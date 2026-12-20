CREATE TABLE IF NOT EXISTS auth_nonces (
  wallet_address text PRIMARY KEY,
  nonce text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  wallet_address text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_wallet_idx ON sessions (wallet_address);

CREATE TABLE IF NOT EXISTS organizations (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS organization_members (
  org_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  wallet_address text NOT NULL,
  email text,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'treasurer', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, wallet_address)
);
ALTER TABLE organization_members ADD COLUMN IF NOT EXISTS email text;

CREATE TABLE IF NOT EXISTS notification_preferences (
  org_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  wallet_address text NOT NULL,
  payroll_funded boolean NOT NULL DEFAULT true,
  payment_claimed boolean NOT NULL DEFAULT true,
  run_expired boolean NOT NULL DEFAULT true,
  report_ready boolean NOT NULL DEFAULT true,
  treasury_approval boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, wallet_address)
);

CREATE TABLE IF NOT EXISTS notifications (
  id bigserial PRIMARY KEY,
  org_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  wallet_address text NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  delivery_status text NOT NULL DEFAULT 'in_app',
  delivery_error text,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'in_app';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS delivery_error text;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
CREATE INDEX IF NOT EXISTS notifications_org_wallet_idx ON notifications (org_id, wallet_address, created_at DESC);

CREATE TABLE IF NOT EXISTS compliance_reports (
  id bigserial PRIMARY KEY,
  org_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  report_type text NOT NULL,
  period_start date,
  period_end date,
  status text NOT NULL DEFAULT 'generated',
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS compliance_reports_org_idx ON compliance_reports (org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS treasury_policies (
  org_id bigint PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  require_funding_approval boolean NOT NULL DEFAULT false,
  require_reclaim_approval boolean NOT NULL DEFAULT false,
  required_approvals integer NOT NULL DEFAULT 1 CHECK (required_approvals BETWEEN 1 AND 5),
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS treasury_approvals (
  id bigserial PRIMARY KEY,
  org_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  action_type text NOT NULL CHECK (action_type IN ('fund_run', 'reclaim_unclaimed')),
  run_id bigint NOT NULL,
  requested_by text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  required_approvals integer NOT NULL DEFAULT 1 CHECK (required_approvals BETWEEN 1 AND 5),
  approvals jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS treasury_approvals_org_idx ON treasury_approvals (org_id, created_at DESC);
