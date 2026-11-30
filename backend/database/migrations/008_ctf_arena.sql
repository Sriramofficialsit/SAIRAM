--
-- CTF Arena: per-account challenge progress and every flag attempt.
-- The challenges themselves live in backend/ctf/challenges/ (one folder
-- each); the database only records what learners did. Safe to run more than once.
--

BEGIN;

-- One row per learner per challenge, created when the challenge is opened.
-- No foreign key intentionally: account_id may refer to an account in
-- users, organisation or professionals (account_type says which), as in lab_progress.
CREATE TABLE IF NOT EXISTS public.ctf_progress (
    account_id UUID NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    challenge_slug VARCHAR(60) NOT NULL,
    status VARCHAR(20) DEFAULT 'in_progress' NOT NULL,
    hints_revealed INTEGER DEFAULT 0 NOT NULL,
    hint_penalty INTEGER DEFAULT 0 NOT NULL,
    attempts INTEGER DEFAULT 0 NOT NULL,
    -- Points minus hint penalties, fixed when the challenge is solved
    score INTEGER,
    -- Challenge-specific state, e.g. {"ssh": true} once a simulated SSH login worked
    state JSONB DEFAULT '{}'::jsonb NOT NULL,
    started_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    solved_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT ctf_progress_pkey PRIMARY KEY (account_id, account_type, challenge_slug),
    CONSTRAINT ctf_progress_account_type_check
        CHECK (account_type IN ('learner', 'organisation', 'professionals')),
    CONSTRAINT ctf_progress_status_check
        CHECK (status IN ('in_progress', 'solved'))
);

-- Scoreboard and per-challenge solve counts
CREATE INDEX IF NOT EXISTS ctf_progress_status_idx ON public.ctf_progress (status, challenge_slug);

-- Every flag attempt. The answer is stored as a SHA-256 hash only, which is
-- enough to spot one learner submitting another learner's per-user flag.
CREATE TABLE IF NOT EXISTS public.ctf_submissions (
    id UUID DEFAULT gen_random_uuid() NOT NULL,
    account_id UUID NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    challenge_slug VARCHAR(60) NOT NULL,
    answer_hash VARCHAR(64) NOT NULL,
    correct BOOLEAN NOT NULL,
    submitted_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT ctf_submissions_pkey PRIMARY KEY (id),
    CONSTRAINT ctf_submissions_account_type_check
        CHECK (account_type IN ('learner', 'organisation', 'professionals'))
);

CREATE INDEX IF NOT EXISTS ctf_submissions_account_idx
    ON public.ctf_submissions (account_id, account_type, submitted_at);
CREATE INDEX IF NOT EXISTS ctf_submissions_challenge_idx
    ON public.ctf_submissions (challenge_slug, answer_hash);

-- The NexaCorp labs became arena challenges with the same slugs. Carry
-- every learner's lab progress over (completed -> solved, score, hints,
-- attempts, simulated logins), so completions and certificates are kept.
-- lab_progress itself is left in place; a later migration drops it.
INSERT INTO public.ctf_progress (
    account_id, account_type, challenge_slug, status, hints_revealed, hint_penalty,
    attempts, score, state, started_at, solved_at, updated_at
)
SELECT
    account_id, account_type, lab_slug,
    CASE WHEN status = 'completed' THEN 'solved' ELSE 'in_progress' END,
    hints_revealed, hint_penalty, attempts, score, state, started_at, completed_at, updated_at
FROM public.lab_progress
WHERE lab_slug IN ('nexacorp-passive', 'nexacorp-active')
ON CONFLICT (account_id, account_type, challenge_slug) DO NOTHING;

COMMIT;
