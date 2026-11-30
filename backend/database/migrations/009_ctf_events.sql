--
-- CTF Arena events: limited-time competitions an admin builds from Cyber
-- Range challenges (backend/ctf/notes.md section 14). Event progress is kept
-- apart from Range progress (ctf_progress). Safe to run more than once.
--

BEGIN;

CREATE TABLE IF NOT EXISTS public.ctf_events (
    id UUID DEFAULT gen_random_uuid() NOT NULL,
    title VARCHAR(120) NOT NULL,
    description TEXT DEFAULT '' NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    -- draft: only admins see it; published: listed in the CTF Arena
    status VARCHAR(20) DEFAULT 'draft' NOT NULL,
    -- NULL: open to everyone; otherwise only that organization's members.
    -- No foreign key, so deleting an organization never fails on its events.
    organization_id UUID,
    -- Score needed during the event to claim its certificate
    min_score INTEGER DEFAULT 0 NOT NULL,
    created_by UUID,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT ctf_events_pkey PRIMARY KEY (id),
    CONSTRAINT ctf_events_status_check CHECK (status IN ('draft', 'published')),
    CONSTRAINT ctf_events_dates_check CHECK (ends_at > starts_at),
    CONSTRAINT ctf_events_min_score_check CHECK (min_score >= 0)
);

CREATE INDEX IF NOT EXISTS ctf_events_status_idx ON public.ctf_events (status, starts_at);

-- Which challenges an event uses, in display order
CREATE TABLE IF NOT EXISTS public.ctf_event_challenges (
    event_id UUID NOT NULL,
    challenge_slug VARCHAR(60) NOT NULL,
    position INTEGER DEFAULT 0 NOT NULL,

    CONSTRAINT ctf_event_challenges_pkey PRIMARY KEY (event_id, challenge_slug),
    CONSTRAINT ctf_event_challenges_event_id_fkey FOREIGN KEY (event_id)
        REFERENCES public.ctf_events (id) ON DELETE CASCADE
);

-- Who registered for an event. account_id may refer to users, organisation
-- or professionals (account_type says which), so no foreign key to them.
CREATE TABLE IF NOT EXISTS public.ctf_event_participants (
    event_id UUID NOT NULL,
    account_id UUID NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    registered_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT ctf_event_participants_pkey PRIMARY KEY (event_id, account_id, account_type),
    CONSTRAINT ctf_event_participants_event_id_fkey FOREIGN KEY (event_id)
        REFERENCES public.ctf_events (id) ON DELETE CASCADE,
    CONSTRAINT ctf_event_participants_account_type_check
        CHECK (account_type IN ('learner', 'organisation', 'professionals'))
);

CREATE INDEX IF NOT EXISTS ctf_event_participants_account_idx
    ON public.ctf_event_participants (account_id, account_type);

-- Progress inside an event: the same columns as ctf_progress, per event
CREATE TABLE IF NOT EXISTS public.ctf_event_progress (
    event_id UUID NOT NULL,
    account_id UUID NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    challenge_slug VARCHAR(60) NOT NULL,
    status VARCHAR(20) DEFAULT 'in_progress' NOT NULL,
    hints_revealed INTEGER DEFAULT 0 NOT NULL,
    hint_penalty INTEGER DEFAULT 0 NOT NULL,
    attempts INTEGER DEFAULT 0 NOT NULL,
    score INTEGER,
    state JSONB DEFAULT '{}'::jsonb NOT NULL,
    started_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    solved_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT ctf_event_progress_pkey PRIMARY KEY (event_id, account_id, account_type, challenge_slug),
    CONSTRAINT ctf_event_progress_event_id_fkey FOREIGN KEY (event_id)
        REFERENCES public.ctf_events (id) ON DELETE CASCADE,
    CONSTRAINT ctf_event_progress_account_type_check
        CHECK (account_type IN ('learner', 'organisation', 'professionals')),
    CONSTRAINT ctf_event_progress_status_check
        CHECK (status IN ('in_progress', 'solved'))
);

-- Event scoreboards
CREATE INDEX IF NOT EXISTS ctf_event_progress_status_idx
    ON public.ctf_event_progress (event_id, status);

-- Flag attempts made inside an event (NULL: a Cyber Range attempt)
ALTER TABLE public.ctf_submissions ADD COLUMN IF NOT EXISTS event_id UUID;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ctf_submissions_event_id_fkey') THEN
        ALTER TABLE public.ctf_submissions
            ADD CONSTRAINT ctf_submissions_event_id_fkey FOREIGN KEY (event_id)
            REFERENCES public.ctf_events (id) ON DELETE CASCADE;
    END IF;
END $$;

COMMIT;
