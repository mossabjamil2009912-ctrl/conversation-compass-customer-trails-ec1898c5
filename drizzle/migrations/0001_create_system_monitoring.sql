CREATE TABLE public.monitored_systems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone text NOT NULL,
  customer_name text NOT NULL DEFAULT '',
  brand text NOT NULL,
  station_id text NOT NULL,
  serial text NOT NULL DEFAULT '',
  expected_daily_kwh numeric,
  tariff_per_kwh numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand, station_id)
);
CREATE INDEX monitored_systems_phone_idx ON public.monitored_systems (customer_phone);
CREATE TABLE public.system_readings (
  id bigserial PRIMARY KEY,
  system_id uuid NOT NULL REFERENCES public.monitored_systems(id) ON DELETE CASCADE,
  ts timestamptz NOT NULL,
  pv_kw numeric, load_kw numeric, grid_kw numeric, soc numeric, battery_v numeric,
  day_pv_kwh numeric,
  fault_codes text[] NOT NULL DEFAULT '{}',
  UNIQUE (system_id, ts)
);
CREATE INDEX system_readings_sys_ts_idx ON public.system_readings (system_id, ts DESC);
CREATE TABLE public.system_daily (
  system_id uuid NOT NULL REFERENCES public.monitored_systems(id) ON DELETE CASCADE,
  day date NOT NULL,
  pv_kwh numeric NOT NULL DEFAULT 0,
  expected_kwh numeric,
  empty_at timestamptz,
  PRIMARY KEY (system_id, day)
);
CREATE TABLE public.system_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  system_id uuid NOT NULL REFERENCES public.monitored_systems(id) ON DELETE CASCADE,
  kind text NOT NULL,
  detail text NOT NULL DEFAULT '',
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX system_alerts_open_idx ON public.system_alerts (system_id, kind) WHERE resolved_at IS NULL;
ALTER TABLE public.monitored_systems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_alerts ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.monitored_systems, public.system_readings, public.system_daily, public.system_alerts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.system_readings_id_seq TO service_role;