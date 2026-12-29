-- 3.18 : la liste des appareils inscrits aux notifications suit la même règle que les autres données :
-- si la double authentification est active, une session sans code ne lit ni ne retire rien.
drop policy if exists push_sub_mfa on public.push_subscriptions;
create policy push_sub_mfa on public.push_subscriptions as restrictive for all to authenticated
  using ((select byk_private.mfa_ok())) with check ((select byk_private.mfa_ok()));
