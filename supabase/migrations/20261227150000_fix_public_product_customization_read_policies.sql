-- Correct public read predicates for ingredient and option-group relations.
-- Keep visibility limited to active entities linked to published products.

drop policy if exists "Public can read ingredients used by published products"
  on public.ingredients;

create policy "Public can read ingredients used by published products"
  on public.ingredients
  for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
      from public.product_ingredients pi
      join public.products p on p.id = pi.product_id
      where pi.ingredient_id = ingredients.id
        and p.is_published = true
    )
  );

drop policy if exists "Public can read active option groups for published products"
  on public.option_groups;

create policy "Public can read active option groups for published products"
  on public.option_groups
  for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
      from public.product_option_groups pog
      join public.products p on p.id = pog.product_id
      where pog.option_group_id = option_groups.id
        and p.is_published = true
    )
  );
