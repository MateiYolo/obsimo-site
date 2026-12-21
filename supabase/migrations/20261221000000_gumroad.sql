-- Ventes Gumroad (plugin Gate Away) : nouveau canal « gumroad » pour merch_sales.
-- À lancer une fois dans Supabase (SQL Editor) AVANT de déployer le code qui importe les ventes Gumroad.
-- Le produit lui-même (Plugin / Gate Away, 100 € de frais) est créé par le patch 2026-12-21-gate-away
-- (api/_lib/patches.js), rien à faire ici pour lui.

alter table public.merch_sales drop constraint merch_sales_channel_check;
alter table public.merch_sales add constraint merch_sales_channel_check
  check (channel in ('shopify', 'sumup', 'bandcamp', 'cash', 'other', 'wholesale', 'gumroad'));
