-- Review-only patch. Run against the ISOLATED LOCAL QA DATABASE ONLY.
-- Do not apply to hosted Supabase or a shared environment without approval.
-- The existing 20261215160000 migration remains immutable.
BEGIN;

CREATE OR REPLACE VIEW public.rlg_public_verified_businesses
WITH (security_invoker = true, security_barrier = true) AS
SELECT b.id, b.slug, b.business_name, b.category, b.description,
       b.neighborhood, b.city, b.state, b.website, b.image_url, b.logo_url,
       b.rating, b.price_tier, b.participation_tier,
       b.address, b.phone, b.latitude, b.longitude,
       b.localness_score, b.quality_score, b.is_verified, b.is_active
FROM public.rlg_businesses b
WHERE b.is_active = true
  AND (
    SELECT e.status
    FROM public.rlg_business_verification_evidence e
    WHERE e.business_id = b.id
    ORDER BY e.reviewed_at DESC, e.created_at DESC, e.id DESC
    LIMIT 1
  ) = 'approved';

-- Preserve service-only access; changing the view must not expose evidence data.
REVOKE ALL ON public.rlg_public_verified_businesses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.rlg_public_verified_businesses TO service_role;

CREATE OR REPLACE FUNCTION public.rlg_validate_placement_event()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE a public.rlg_vehicle_assignments%ROWTYPE;
DECLARE p public.rlg_vehicle_placements%ROWTYPE;
BEGIN
  IF new.is_qa IS DISTINCT FROM true OR new.test_run_id IS NULL THEN
    RAISE EXCEPTION 'Only isolated QA placement events are permitted';
  END IF;
  SELECT * INTO a FROM public.rlg_vehicle_assignments
    WHERE id = new.assignment_id FOR SHARE;
  SELECT * INTO p FROM public.rlg_vehicle_placements
    WHERE id = new.placement_id FOR SHARE;
  IF a.id IS NULL OR p.id IS NULL OR a.placement_id <> p.id
    OR a.driver_id <> new.driver_id OR p.campaign_code <> new.campaign_code
    OR a.status <> 'active' OR p.status <> 'active'
    OR a.valid_from > statement_timestamp()
    OR (a.valid_until IS NOT NULL AND a.valid_until <= statement_timestamp())
    OR NOT EXISTS (SELECT 1 FROM public.drivers d
                   WHERE d.id = a.driver_id AND d.status = 'active')
  THEN
    RAISE EXCEPTION 'Invalid current placement event authority';
  END IF;

  IF new.event_type = 'business_action_click'
     AND (new.business_slug IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.rlg_public_verified_businesses b
       WHERE b.slug = new.business_slug
     ))
  THEN
    RAISE EXCEPTION 'Business action needs a current published business';
  END IF;
  RETURN new;
END $$;

REVOKE ALL ON FUNCTION public.rlg_validate_placement_event()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rlg_validate_placement_event() TO service_role;

COMMIT;
