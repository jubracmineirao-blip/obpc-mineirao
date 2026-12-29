-- Keep each Spotify reference limited to the resource types exposed by its form.
alter table public.worship_playlists
  drop constraint if exists worship_playlists_spotify_url_check;
alter table public.worship_playlists
  add constraint worship_playlists_spotify_url_check
  check (spotify_url is null or spotify_url ~ '^https://open[.]spotify[.]com/(intl-[a-z]{2}(-[a-z]{2})?/)?playlist/[A-Za-z0-9]{22}([?].*)?$') not valid;
alter table public.worship_playlists
  validate constraint worship_playlists_spotify_url_check;

alter table public.worship_videos
  drop constraint if exists worship_videos_spotify_url_check;
alter table public.worship_videos
  add constraint worship_videos_spotify_url_check
  check (spotify_url is null or spotify_url ~ '^https://open[.]spotify[.]com/(intl-[a-z]{2}(-[a-z]{2})?/)?(track|playlist)/[A-Za-z0-9]{22}([?].*)?$') not valid;
alter table public.worship_videos
  validate constraint worship_videos_spotify_url_check;
