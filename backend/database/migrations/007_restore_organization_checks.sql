--
-- Restores what 004 creates on databases where the old Prisma migrations
-- created the organizations tables instead (db:migrate then recorded 004
-- without running it). Those databases had ck_organization_*_v1_<hash>
-- checks, which 006 drops, and no organisation_organization_id_idx.
--
-- On any other database it changes nothing. Safe to run more than once.
--

BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_organization_type_v1') THEN
        ALTER TABLE public.organizations
            ADD CONSTRAINT ck_organization_type_v1 CHECK (type IN ('college', 'company'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_organization_status_v1') THEN
        ALTER TABLE public.organizations
            ADD CONSTRAINT ck_organization_status_v1 CHECK (status IN ('active', 'inactive'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_organisation_organization_id') THEN
        ALTER TABLE public.organisation
            ADD CONSTRAINT fk_organisation_organization_id
            FOREIGN KEY (organization_id) REFERENCES public.organizations (id)
            ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS organisation_organization_id_idx
    ON public.organisation (organization_id);

COMMIT;
