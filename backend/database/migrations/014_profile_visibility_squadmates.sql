--
-- Profile visibility gets a middle option.
--   account_profiles.visibility  'public'      every signed-in member can open the profile
--                                'squadmates'  only members who share a squad with the owner
--                                'private'     nobody but the owner (others see the nickname)
-- Safe to run more than once.
--

BEGIN;

ALTER TABLE public.account_profiles DROP CONSTRAINT IF EXISTS account_profiles_visibility_check;
ALTER TABLE public.account_profiles ADD CONSTRAINT account_profiles_visibility_check
    CHECK (visibility IN ('public', 'squadmates', 'private'));

COMMIT;
