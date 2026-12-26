-- Disable direct-link walk-in order submission.
-- Visitors without a table QR may browse and prepare a local selection only.
update public.restaurant_tables
   set qr_token_hash = null,
       updated_at = now()
 where legacy_id = 'mf39-walkin';
