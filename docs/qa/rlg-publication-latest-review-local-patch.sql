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

-- The admin QA migration replaces the earlier guard with this actual trigger
-- function. Enforce publication here, not on the superseded function.
CREATE OR REPLACE FUNCTION public.rlg_guard_placement_event_authority()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $rlg$
DECLARE
 v_placement public.rlg_vehicle_placements%ROWTYPE;
 v_assignment public.rlg_vehicle_assignments%ROWTYPE;
 v_driver public.drivers%ROWTYPE;
BEGIN
 IF new.is_qa IS DISTINCT FROM true OR new.test_run_id IS NULL THEN
   RAISE EXCEPTION 'Only isolated QA placement events are permitted';
 END IF;
 SELECT * INTO v_placement FROM public.rlg_vehicle_placements
  WHERE id=new.placement_id FOR SHARE;
 IF v_placement.id IS NULL OR v_placement.status<>'active' OR
    v_placement.campaign_code<>new.campaign_code THEN
   RAISE EXCEPTION 'Placement inactive or campaign mismatch';
 END IF;
 SELECT * INTO v_assignment FROM public.rlg_vehicle_assignments
  WHERE id=new.assignment_id AND placement_id=v_placement.id FOR SHARE;
 IF v_assignment.id IS NULL OR v_assignment.driver_id<>new.driver_id OR
    v_assignment.status<>'active' OR
    v_assignment.valid_from>statement_timestamp() OR
    (v_assignment.valid_until IS NOT NULL AND
     v_assignment.valid_until<=statement_timestamp()) THEN
   RAISE EXCEPTION 'Placement assignment no longer authoritative';
 END IF;
 SELECT * INTO v_driver FROM public.drivers WHERE id=new.driver_id FOR SHARE;
 IF v_driver.id IS NULL OR v_driver.status<>'active' THEN
   RAISE EXCEPTION 'Driver no longer active';
 END IF;
 IF new.event_type='business_action_click' AND
   (new.business_slug IS NULL OR NOT EXISTS(
     SELECT 1 FROM public.rlg_public_verified_businesses b
     WHERE b.slug=new.business_slug
   )) THEN
   RAISE EXCEPTION 'Business action requires current approval';
 END IF;
 RETURN new;
END $rlg$;

REVOKE ALL ON FUNCTION public.rlg_guard_placement_event_authority()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rlg_guard_placement_event_authority() TO service_role;

COMMIT;
