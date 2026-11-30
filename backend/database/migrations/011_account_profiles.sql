--
-- Public profiles: one row per account (learner, organisation or
-- professionals) with what other members see and how the account is named
-- on certificates.
--   nickname          the only name other members see (chat, community,
--                     leaderboards, profile). Unique across all accounts,
--                     ignoring case. The login username is never shown.
--   certificate_name  the (real) name printed on new certificates; private.
--                     Certificates already issued keep the name they have.
--   visibility        'public': members can open the profile; 'private':
--                     they see only the nickname
--   show_*            hide single sections of a public profile
-- Every existing account gets its current username as nickname (it was
-- already public). Safe to run more than once.
--

BEGIN;

-- No foreign key intentionally: account_id may refer to an account in
-- users, organisation or professionals (account_type says which), as in
-- ctf_progress. Rows are deleted with the account (services/accountDataService.js).
CREATE TABLE IF NOT EXISTS public.account_profiles (
    account_id UUID NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    nickname VARCHAR(32) NOT NULL,
    certificate_name VARCHAR(80),
    visibility VARCHAR(10) DEFAULT 'public' NOT NULL,
    show_stats BOOLEAN DEFAULT true NOT NULL,
    show_achievements BOOLEAN DEFAULT true NOT NULL,
    show_certificates BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT account_profiles_pkey PRIMARY KEY (account_id, account_type),
    CONSTRAINT account_profiles_account_type_check
        CHECK (account_type IN ('learner', 'organisation', 'professionals')),
    CONSTRAINT account_profiles_visibility_check
        CHECK (visibility IN ('public', 'private'))
);

-- Nicknames are unique ignoring case ("Neo" and "neo" are the same name)
CREATE UNIQUE INDEX IF NOT EXISTS account_profiles_nickname_lower_key
    ON public.account_profiles (lower(nickname::text));

-- Existing accounts keep the name members already know them by. Usernames
-- are unique per table; in the rare case two tables share one, the newer
-- account gets a short suffix from its id. ON CONFLICT skips accounts that
-- already have a row (re-runs) and any remaining clash; an account without
-- a row is shown as "member-<id>" until its owner picks a nickname.
INSERT INTO public.account_profiles (account_id, account_type, nickname)
SELECT id,
       account_type,
       CASE WHEN rn = 1 THEN username
            ELSE left(username, 24) || '_' || left(replace(id::text, '-', ''), 6)
       END
FROM (
    SELECT id, account_type, username,
           row_number() OVER (PARTITION BY lower(username) ORDER BY created_at NULLS LAST, id) AS rn
    FROM (
        SELECT id, 'learner' AS account_type, username::text AS username, created_at FROM public.users
        UNION ALL
        SELECT id, 'organisation', username::text, created_at FROM public.organisation
        UNION ALL
        SELECT id, 'professionals', username::text, created_at FROM public.professionals
    ) accounts
) numbered
ON CONFLICT DO NOTHING;

COMMIT;
