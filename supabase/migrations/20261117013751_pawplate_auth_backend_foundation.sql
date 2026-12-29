-- Recovered from the recorded foundation migration. No account data or credentials.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE FUNCTION private.valid_schedule_days(days smallint[])
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT cardinality(days) BETWEEN 1 AND 7
    AND array_ndims(days) = 1
    AND days <@ ARRAY[1,2,3,4,5,6,7]::smallint[]
    AND array_position(days, NULL) IS NULL
    AND cardinality(days) = (SELECT count(DISTINCT day) FROM unnest(days) AS day);
$$;

CREATE FUNCTION private.valid_schedule_timezone(zone text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = zone);
$$;

CREATE FUNCTION private.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.valid_schedule_days(smallint[]),
  private.valid_schedule_timezone(text), private.touch_updated_at()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.valid_schedule_days(smallint[]),
  private.valid_schedule_timezone(text) TO authenticated, service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  display_name text CHECK (char_length(display_name) BETWEEN 1 AND 100 AND btrim(display_name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.feeders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100 AND btrim(name) <> ''),
  -- Only trusted provisioning may create records; this flag never grants device access.
  is_development boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feeders_owner_id_idx ON public.feeders(owner_id);

CREATE TABLE public.bowls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feeder_id uuid NOT NULL REFERENCES public.feeders(id) ON DELETE RESTRICT,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
  name text CHECK (char_length(name) BETWEEN 1 AND 100 AND btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (feeder_id, position),
  UNIQUE (feeder_id, id)
);

CREATE TABLE public.feeding_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feeder_id uuid NOT NULL REFERENCES public.feeders(id) ON DELETE RESTRICT,
  bowl_id uuid NOT NULL,
  local_time time(0) without time zone NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC' CHECK (private.valid_schedule_timezone(timezone)),
  -- ISO weekdays: Monday=1 through Sunday=7; duplicates and NULL entries are invalid.
  recurring_days smallint[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6,7]::smallint[]
    CHECK (private.valid_schedule_days(recurring_days)),
  enabled boolean NOT NULL DEFAULT false,
  execution_status text NOT NULL DEFAULT 'local_only'
    CHECK (execution_status IN ('local_only', 'accepted', 'rejected')),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (feeder_id, bowl_id) REFERENCES public.bowls(feeder_id, id) ON DELETE RESTRICT,
  CHECK ((execution_status = 'accepted') = (accepted_at IS NOT NULL)),
  -- A future hardware milestone must explicitly remove this gate before accepting schedules.
  CONSTRAINT schedules_milestone_1_no_execution CHECK (execution_status = 'local_only')
);
CREATE INDEX feeding_schedules_feeder_bowl_idx ON public.feeding_schedules(feeder_id, bowl_id);

CREATE TABLE public.food_detections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feeder_id uuid NOT NULL REFERENCES public.feeders(id) ON DELETE RESTRICT,
  bowl_id uuid NOT NULL,
  source_detection_id text CHECK (char_length(source_detection_id) BETWEEN 1 AND 255),
  success boolean NOT NULL,
  captured_at timestamptz NOT NULL,
  completed_at timestamptz,
  food_class text NOT NULL CHECK (food_class IN (
    'empty_bowl', 'pate_wet_food_bowl', 'stew_wet_food_bowl', 'milk_bowl', 'unclear', 'unsupported'
  )),
  confidence text NOT NULL DEFAULT 'unknown' CHECK (confidence IN ('low', 'medium', 'high', 'unknown')),
  uncertain boolean NOT NULL,
  food_present boolean NOT NULL,
  notes text NOT NULL DEFAULT '',
  display_name text NOT NULL,
  model_used text,
  analysis_image_filename text,
  captured_image_filename text,
  processed_image_filename text,
  analysis_runtime_seconds double precision CHECK (analysis_runtime_seconds >= 0 AND analysis_runtime_seconds < 'Infinity'::double precision),
  total_runtime_seconds double precision CHECK (total_runtime_seconds >= 0 AND total_runtime_seconds < 'Infinity'::double precision),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (feeder_id, bowl_id) REFERENCES public.bowls(feeder_id, id) ON DELETE RESTRICT,
  CHECK (completed_at IS NULL OR completed_at >= captured_at)
);
CREATE INDEX food_detections_feeder_bowl_idx ON public.food_detections(feeder_id, bowl_id);
CREATE INDEX food_detections_feeder_captured_idx ON public.food_detections(feeder_id, captured_at DESC);
CREATE UNIQUE INDEX food_detections_source_id_idx ON public.food_detections(feeder_id, source_detection_id)
  WHERE source_detection_id IS NOT NULL;

CREATE TABLE public.feeder_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feeder_id uuid NOT NULL REFERENCES public.feeders(id) ON DELETE RESTRICT,
  bowl_id uuid,
  event_type text NOT NULL CHECK (char_length(event_type) BETWEEN 1 AND 100 AND btrim(event_type) <> ''),
  status text NOT NULL CHECK (status IN ('info', 'success', 'warning', 'error')),
  occurred_at timestamptz NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- NULL bowl_id is valid for feeder-wide events; other values must match the feeder.
  FOREIGN KEY (feeder_id, bowl_id) REFERENCES public.bowls(feeder_id, id) ON DELETE RESTRICT
);
CREATE INDEX feeder_events_feeder_bowl_idx ON public.feeder_events(feeder_id, bowl_id);
CREATE INDEX feeder_events_feeder_occurred_idx ON public.feeder_events(feeder_id, occurred_at DESC);

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER feeders_updated_at BEFORE UPDATE ON public.feeders
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER bowls_updated_at BEFORE UPDATE ON public.bowls
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER feeding_schedules_updated_at BEFORE UPDATE ON public.feeding_schedules
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feeders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bowls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feeding_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_detections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feeder_events ENABLE ROW LEVEL SECURITY;

-- Clear project default grants before granting only the mobile operations we support.
REVOKE ALL ON TABLE public.profiles, public.feeders, public.bowls,
  public.feeding_schedules, public.food_detections, public.feeder_events
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.profiles, public.feeders, public.bowls,
  public.feeding_schedules, public.food_detections, public.feeder_events TO authenticated;
GRANT INSERT (id, display_name), UPDATE (display_name) ON public.profiles TO authenticated;
GRANT UPDATE (name) ON public.feeders TO authenticated;
GRANT INSERT (feeder_id, bowl_id, local_time, timezone, recurring_days, enabled),
  UPDATE (local_time, timezone, recurring_days, enabled) ON public.feeding_schedules TO authenticated;
GRANT DELETE ON public.feeding_schedules TO authenticated;
-- Trusted backend credentials remain server-only. There is no mobile grant for telemetry writes.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles, public.feeders, public.bowls,
  public.feeding_schedules, public.food_detections, public.feeder_events TO service_role;

CREATE POLICY profiles_select_self ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));
CREATE POLICY profiles_insert_self ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY feeders_select_owned ON public.feeders FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
CREATE POLICY feeders_update_owned ON public.feeders FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid())) WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY bowls_select_owned ON public.bowls FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = bowls.feeder_id AND f.owner_id = (SELECT auth.uid())));

CREATE POLICY schedules_select_owned ON public.feeding_schedules FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = feeding_schedules.feeder_id AND f.owner_id = (SELECT auth.uid())));
CREATE POLICY schedules_insert_owned ON public.feeding_schedules FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = feeding_schedules.feeder_id AND f.owner_id = (SELECT auth.uid())));
CREATE POLICY schedules_update_owned ON public.feeding_schedules FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = feeding_schedules.feeder_id AND f.owner_id = (SELECT auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = feeding_schedules.feeder_id AND f.owner_id = (SELECT auth.uid())));
CREATE POLICY schedules_delete_owned ON public.feeding_schedules FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = feeding_schedules.feeder_id AND f.owner_id = (SELECT auth.uid())));

CREATE POLICY detections_select_owned ON public.food_detections FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = food_detections.feeder_id AND f.owner_id = (SELECT auth.uid())));
CREATE POLICY events_select_owned ON public.feeder_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.feeders f WHERE f.id = feeder_events.feeder_id AND f.owner_id = (SELECT auth.uid())));
