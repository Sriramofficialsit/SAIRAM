--
-- Databases built before the organisation table was renamed from learners
-- can carry a second UNIQUE (username) constraint, learners_username_key,
-- identical to users_username_key (the one the Prisma contract expects).
-- Prisma's `db verify` then fails ("duplicate id among siblings:
-- sql-unique/unique:username") and the startup contract check can't run.
-- Dropping the leftover keeps usernames unique through users_username_key.
-- Safe to run more than once.
--

BEGIN;

ALTER TABLE public.organisation DROP CONSTRAINT IF EXISTS learners_username_key;

COMMIT;
