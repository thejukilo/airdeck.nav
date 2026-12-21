-- Airdeck Nav — charts entitlement (club "charts" module)
--
-- Apply to the SAME Supabase project as the Airdeck management app.
-- Reviewed migration — apply via the Supabase SQL editor or Airdeck's
-- migration process. It is additive and safe (one function + grant).
--
-- Model: the paid "charts" subscription is a per-club (tenant) module, billed
-- through the existing Airdeck club invoicing. A club's `tenants.modules` jsonb
-- gets `"charts": true` when the club subscribes (unlike the opt-OUT modules,
-- charts is opt-IN: absent/false = no access). A pilot is entitled when they are
-- a member of any club whose charts module is on.
--
-- The nav app (anon key, authenticated user) calls:  select nav_has_charts();
-- SECURITY DEFINER so it can read tenants/memberships without broad grants;
-- it returns ONLY a boolean for the current user — no data is exposed.

begin;

create or replace function public.nav_has_charts()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.tenant_memberships tm
    join public.tenants t on t.id = tm.tenant_id
    where tm.user_id = auth.uid()
      and coalesce((t.modules ->> 'charts')::boolean, false) = true
  );
$$;

revoke all on function public.nav_has_charts() from public;
grant execute on function public.nav_has_charts() to authenticated;

commit;

-- To enable charts for a club (its billing is handled in Airdeck):
--   update public.tenants
--     set modules = modules || jsonb_build_object('charts', true)
--     where id = '<tenant-id>';
