--
-- Profile pictures. The image itself is stored in MongoDB ("avatars", one
-- small 256x256 image per account, see services/profileService.js); this
-- column says when it last changed (NULL = no picture). It's part of the
-- picture's URL (?v=), so browsers can cache it forever and still see a
-- new one at once. Safe to run more than once.
--

BEGIN;

ALTER TABLE public.account_profiles ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ;

COMMIT;
