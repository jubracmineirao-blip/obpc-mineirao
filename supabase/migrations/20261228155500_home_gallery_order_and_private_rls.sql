alter table public.gallery_photos
  add column if not exists sort_order integer not null default 0;

create index if not exists gallery_photos_album_order_idx
  on public.gallery_photos (gallery_id, sort_order, created_at);

-- private.live_discovery is in the non-exposed private schema and has no browser policy.
-- Enable RLS as defense in depth; owner-controlled SECURITY DEFINER routines continue to work.
alter table private.live_discovery enable row level security;
