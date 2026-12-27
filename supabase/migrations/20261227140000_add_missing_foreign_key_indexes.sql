-- Add indexes for foreign keys flagged by the Supabase performance advisor.
-- These indexes are additive and preserve all existing restaurant data.

create index if not exists notifications_order_id_idx
  on public.notifications (order_id);

create index if not exists order_items_product_id_idx
  on public.order_items (product_id);

create index if not exists orders_waiter_id_idx
  on public.orders (waiter_id);
