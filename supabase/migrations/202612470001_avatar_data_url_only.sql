-- A profile picture is an uploaded image only: an outside link would let its host log who views it.
-- The API refuses links; this stops a direct write to the own profile row too. Links already stored are cleared.
alter table public.profiles drop constraint if exists profiles_avatar_data_only;

update public.profiles
set avatar_url = null
where avatar_url is not null
  and not (avatar_url ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' and length(avatar_url) <= 200000);

alter table public.profiles add constraint profiles_avatar_data_only
  check (avatar_url is null or (avatar_url ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' and length(avatar_url) <= 200000));
