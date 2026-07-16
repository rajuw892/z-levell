-- ═══════════════════════════════════════════════════════════════════════
-- SIGNUP GRANT (Sprint 0 — 0.1, close the credit-farm vector)
--
-- handle_new_user previously granted 500 credits ≈ 25 full Veo sites to EVERY
-- new signup. Combined with the unauthenticated /api/auth/signup endpoint, a
-- script could mint thousands of accounts and drain real Vertex (Imagen/Veo)
-- spend. Cut the grant to a single trial site.
--
-- A full site = generate(3) + video-build(17) = 20 credits; 25 leaves room for
-- one image regenerate or a couple of chat edits. Sprint 5 makes free-tier
-- output watermarked + *.zlevel.app-only. The route-level rate-limit + CAPTCHA
-- (api/auth/signup) is the other half of this fix.
-- ═══════════════════════════════════════════════════════════════════════

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, credits)
  values (new.id, new.email, 25)
  on conflict (id) do nothing;
  return new;
end;
$$;
