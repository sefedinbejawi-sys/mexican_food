-- Restrict API roles to table privileges required by the current RLS model.
-- Anonymous customers only need SELECT on public menu/configuration tables.
revoke all privileges on all tables in schema public from anon;

grant select on table
  public.categories,
  public.ingredients,
  public.option_groups,
  public.option_items,
  public.product_ingredients,
  public.product_option_groups,
  public.products,
  public.promotions,
  public.restaurant_settings,
  public.restaurant_tables
to anon;

-- These table-level capabilities are not needed by API roles and can bypass RLS.
revoke truncate, references, trigger
on all tables in schema public
from anon, authenticated;
