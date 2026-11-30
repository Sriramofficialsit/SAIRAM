--
-- Adds what 002 would have added to databases where db:migrate recorded 002
-- without running it (databases first set up from an older schema.sql and
-- then the old Prisma migrations). Runs before 006, which indexes these
-- columns and failed there with: column "email_change_token" does not exist.
--
-- On any other database it changes nothing. Safe to run more than once.
--
-- Side effect, only where login_otps.otp is still VARCHAR(6): pending login
-- codes are deleted (as in 002), because they are plaintext and the code now
-- stores hashes. Users just log in again.
--

BEGIN;

-- professionals never had the email change columns the other account tables have
ALTER TABLE public.professionals
    ADD COLUMN IF NOT EXISTS pending_email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS email_change_token TEXT,
    ADD COLUMN IF NOT EXISTS email_change_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS email_change_report_token TEXT,
    ADD COLUMN IF NOT EXISTS linkedin_profile TEXT;

-- login_otps.otp holds a SHA-256 hash, not the 6-digit code
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'login_otps'
          AND column_name = 'otp' AND data_type <> 'text'
    ) THEN
        DELETE FROM public.login_otps;
        ALTER TABLE public.login_otps ALTER COLUMN otp TYPE TEXT;
    END IF;

    -- every login challenge is bound to the password step (as 002)
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'login_otps'
          AND column_name = 'login_token_hash' AND is_nullable = 'YES'
    ) THEN
        DELETE FROM public.login_otps WHERE login_token_hash IS NULL;
        ALTER TABLE public.login_otps ALTER COLUMN login_token_hash SET NOT NULL;
    END IF;
END $$;

COMMIT;
