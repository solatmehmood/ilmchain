-- Root cause of SA-02: the profile save used to slice avatar_url to 500 chars, cutting data URLs in half.
-- The route now validates and keeps the full value. Make the column unbounded text (no-op if already text)
-- and clear values that are not a valid https URL or a complete image data URL.
alter table public.profiles alter column avatar_url type text;

update public.profiles
set avatar_url = null
where avatar_url is not null
  and not (
    avatar_url ~ '^https://[^[:space:]]+$'
    or avatar_url ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
  );
