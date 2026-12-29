create table public.bible_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  edition text not null check (edition in ('livre','onbv')),
  book_id text not null check (book_id ~ '^[A-Z0-9]{3}$'),
  book_name text not null check (length(trim(book_name)) between 1 and 80),
  chapter integer not null check (chapter between 1 and 200),
  verse integer not null check (verse between 1 and 200),
  body text not null default '' check (length(body) <= 4000),
  created_at timestamptz not null default now(),
  unique (user_id, edition, book_id, chapter, verse)
);

alter table public.bible_favorites enable row level security;
revoke all on table public.bible_favorites from anon, authenticated;
grant select, delete on table public.bible_favorites to authenticated;
grant insert (edition, book_id, book_name, chapter, verse, body) on table public.bible_favorites to authenticated;

create policy read_own_bible_favorites on public.bible_favorites
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.approved()));
create policy add_own_bible_favorite on public.bible_favorites
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.approved()));
create policy delete_own_bible_favorite on public.bible_favorites
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.approved()));

create index bible_favorites_user_created_idx on public.bible_favorites(user_id, created_at desc);
