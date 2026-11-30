--
-- CTF replays (backend/ctf/notes.md section 5): a learner who solved a
-- Cyber Range challenge can play it again on a new machine with a new flag.
-- Replays earn nothing: score and solved_at stay those of the first solve.
-- Range only; event progress (ctf_event_progress) has no replays.
-- Safe to run more than once.
--

BEGIN;

-- How many times the challenge was restarted after solving; it's part of the
-- flag and the machine's seed, so each replay has its own
ALTER TABLE public.ctf_progress ADD COLUMN IF NOT EXISTS replays INTEGER DEFAULT 0 NOT NULL;
-- When the current replay was solved (NULL while it's being played)
ALTER TABLE public.ctf_progress ADD COLUMN IF NOT EXISTS replay_solved_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ctf_progress_replays_check') THEN
        ALTER TABLE public.ctf_progress ADD CONSTRAINT ctf_progress_replays_check CHECK (replays >= 0);
    END IF;
END $$;

COMMIT;
