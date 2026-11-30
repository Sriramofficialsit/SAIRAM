--
-- login_otps.login_token_hash: make it a UNIQUE constraint everywhere.
--
-- schema.sql creates it as a UNIQUE constraint, but 002_security_hardening.sql
-- created it as a unique index. Databases upgraded through 002 therefore
-- differed from new ones, and `npm run db:check` (prisma db verify) reported
-- drift. Both enforce uniqueness the same way; this makes them identical.
-- Safe to run more than once: does nothing if the constraint already exists.
--
-- Run (normally through `npm run db:migrate`):
--   docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db \
--     -v ON_ERROR_STOP=1 < database/migrations/005_login_token_hash_constraint.sql
--

BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'login_otps_login_token_hash_key'
          AND conrelid = 'public.login_otps'::regclass
    ) THEN
        IF to_regclass('public.login_otps_login_token_hash_key') IS NOT NULL THEN
            -- Turn the existing unique index into the constraint (no table rewrite)
            ALTER TABLE public.login_otps
                ADD CONSTRAINT login_otps_login_token_hash_key
                UNIQUE USING INDEX login_otps_login_token_hash_key;
        ELSE
            ALTER TABLE public.login_otps
                ADD CONSTRAINT login_otps_login_token_hash_key UNIQUE (login_token_hash);
        END IF;
    END IF;
END $$;

COMMIT;
