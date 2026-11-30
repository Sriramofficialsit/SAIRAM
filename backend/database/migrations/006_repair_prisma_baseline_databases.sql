--
-- Repairs databases that were first created by the old Prisma migration
-- baseline (backend/migrations/app/20260925T1054_baseline, now deleted)
-- instead of database/schema.sql.
--
-- That baseline already had login_otps.attempts and professionals.linkedin_profile,
-- so db:migrate counted 001 and 002 as applied without running them. Those
-- databases kept TIMESTAMP columns, check constraints named ck_<...>_v1_<hash>,
-- a nullable organisation.current_status, and none of 002's indexes, and the
-- backend refused to start with "[CONTRACT] ... disagree".
--
-- This brings them to exactly what schema.sql creates. On a database that is
-- already correct it changes nothing (same columns, same indexes, the check
-- constraints are re-created with identical definitions), so schema.sql and
-- prisma/contract.prisma need no change. Safe to run more than once.
--
-- Fails (and rolls back) if a row breaks one of the check constraints, or if
-- two usernames differ only by case (same as 002).
--

BEGIN;

-- TIMESTAMP -> TIMESTAMPTZ everywhere (as 002). Stored values were written
-- by DB defaults in UTC.
DO $$
DECLARE
    col record;
BEGIN
    FOR col IN
        SELECT table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND data_type = 'timestamp without time zone'
    LOOP
        EXECUTE format(
            'ALTER TABLE public.%I ALTER COLUMN %I TYPE TIMESTAMPTZ USING %I AT TIME ZONE ''UTC''',
            col.table_name, col.column_name, col.column_name
        );
    END LOOP;
END $$;

-- organisation.current_status is NOT NULL (as 001)
UPDATE public.organisation SET current_status = 'active' WHERE current_status IS NULL;
ALTER TABLE public.organisation
    ALTER COLUMN current_status SET NOT NULL;

-- Drop the Prisma baseline's check constraints (ck_<name>_v1_<8 hex>).
-- 004's ck_organization_type_v1 / ck_organization_status_v1 have no hash
-- suffix and are kept.
DO $$
DECLARE
    c record;
BEGIN
    FOR c IN
        SELECT rel.relname AS table_name, con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace ns ON ns.oid = rel.relnamespace
        WHERE ns.nspname = 'public'
          AND con.contype = 'c'
          AND con.conname ~ '^ck_.+_v1_[0-9a-f]{8}$'
    LOOP
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', c.table_name, c.conname);
    END LOOP;
END $$;

-- Check constraints under their schema.sql names and definitions
ALTER TABLE public.admins
    DROP CONSTRAINT IF EXISTS admins_admin_role_check,
    ADD CONSTRAINT admins_admin_role_check
        CHECK (admin_role IN ('admin', 'superior_admin'));

ALTER TABLE public.users
    DROP CONSTRAINT IF EXISTS users_currently_doing_check,
    ADD CONSTRAINT users_currently_doing_check
        CHECK (currently_doing IN ('Student', 'Freelancer', 'Job seeking', 'Other'));

ALTER TABLE public.organisation
    DROP CONSTRAINT IF EXISTS organisation_user_type_check,
    ADD CONSTRAINT organisation_user_type_check
        CHECK (user_type IN ('student', 'faculty'));

ALTER TABLE public.professionals
    DROP CONSTRAINT IF EXISTS professionals_user_type_check,
    ADD CONSTRAINT professionals_user_type_check
        CHECK (user_type IN ('professional', 'recruiter')),
    DROP CONSTRAINT IF EXISTS professionals_designation_check,
    ADD CONSTRAINT professionals_designation_check
        CHECK (designation IN ('HR', 'Technical', 'Management', 'Talent Acquisition'));

ALTER TABLE public.login_otps
    DROP CONSTRAINT IF EXISTS login_otps_account_type_check,
    ADD CONSTRAINT login_otps_account_type_check
        CHECK (account_type IN ('user', 'admin'));

ALTER TABLE public.email_verification_tokens
    DROP CONSTRAINT IF EXISTS email_verification_tokens_user_type_check,
    ADD CONSTRAINT email_verification_tokens_user_type_check
        CHECK (user_type IN ('learner', 'student', 'faculty', 'professional', 'recruiter'));

ALTER TABLE public.password_reset_tokens
    DROP CONSTRAINT IF EXISTS password_reset_tokens_user_type_check,
    ADD CONSTRAINT password_reset_tokens_user_type_check
        CHECK (user_type IN ('learner', 'student', 'faculty', 'professional', 'recruiter'));

ALTER TABLE public.lab_progress
    DROP CONSTRAINT IF EXISTS lab_progress_account_type_check,
    ADD CONSTRAINT lab_progress_account_type_check
        CHECK (account_type IN ('learner', 'organisation', 'professionals')),
    DROP CONSTRAINT IF EXISTS lab_progress_status_check,
    ADD CONSTRAINT lab_progress_status_check
        CHECK (status IN ('in_progress', 'completed'));

-- 002's indexes
CREATE INDEX IF NOT EXISTS login_otps_account_idx ON public.login_otps (account_id, account_type);
CREATE INDEX IF NOT EXISTS email_verification_tokens_user_id_idx ON public.email_verification_tokens (user_id);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_id_idx ON public.password_reset_tokens (user_id);
CREATE INDEX IF NOT EXISTS admin_email_verification_tokens_admin_id_idx ON public.admin_email_verification_tokens (admin_id);
CREATE INDEX IF NOT EXISTS lab_progress_lab_slug_idx ON public.lab_progress (lab_slug, status);

CREATE INDEX IF NOT EXISTS users_email_change_token_idx ON public.users (email_change_token) WHERE email_change_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_email_change_report_token_idx ON public.users (email_change_report_token) WHERE email_change_report_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS organisation_email_change_token_idx ON public.organisation (email_change_token) WHERE email_change_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS organisation_email_change_report_token_idx ON public.organisation (email_change_report_token) WHERE email_change_report_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS professionals_email_change_token_idx ON public.professionals (email_change_token) WHERE email_change_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS professionals_email_change_report_token_idx ON public.professionals (email_change_report_token) WHERE email_change_report_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_pending_email_idx ON public.users (pending_email) WHERE pending_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS organisation_pending_email_idx ON public.organisation (pending_email) WHERE pending_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS professionals_pending_email_idx ON public.professionals (pending_email) WHERE pending_email IS NOT NULL;

-- Case-insensitive unique usernames
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_key ON public.users (LOWER(username));
CREATE UNIQUE INDEX IF NOT EXISTS organisation_username_lower_key ON public.organisation (LOWER(username));
CREATE UNIQUE INDEX IF NOT EXISTS professionals_username_lower_key ON public.professionals (LOWER(username));
CREATE UNIQUE INDEX IF NOT EXISTS admins_username_lower_key ON public.admins (LOWER(username));

COMMIT;
