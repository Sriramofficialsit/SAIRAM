--
-- Squads safety settings (frontend/app/squads/SAFETY_PLAN.md).
--   account_profiles.guidelines_version      the Community Guidelines version the
--   account_profiles.guidelines_accepted_at  member accepted, and when (posting in
--                                            Squads needs the current version)
--   account_profiles.dm_privacy              who can start a DM: 'everyone' (people
--                                            you share no squad with arrive as
--                                            requests), 'squadmates' or 'nobody'
--   ctf_events.chat_lockdown                 while the event is live, its
--                                            participants can read Squads but not post
-- Safe to run more than once.
--

BEGIN;

ALTER TABLE public.account_profiles ADD COLUMN IF NOT EXISTS guidelines_version INTEGER;
ALTER TABLE public.account_profiles ADD COLUMN IF NOT EXISTS guidelines_accepted_at TIMESTAMPTZ;
ALTER TABLE public.account_profiles ADD COLUMN IF NOT EXISTS dm_privacy VARCHAR(12) DEFAULT 'everyone' NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'account_profiles_dm_privacy_check') THEN
        ALTER TABLE public.account_profiles ADD CONSTRAINT account_profiles_dm_privacy_check
            CHECK (dm_privacy IN ('everyone', 'squadmates', 'nobody'));
    END IF;
END $$;

ALTER TABLE public.ctf_events ADD COLUMN IF NOT EXISTS chat_lockdown BOOLEAN DEFAULT false NOT NULL;

COMMIT;
