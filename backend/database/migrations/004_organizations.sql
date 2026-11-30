--
-- Organizations (admin portal): organizations an admin manages, members an
-- admin has suspended, and the link from organisation accounts to their
-- organization. SQL version of the Prisma migrations
-- 20261006T1104_add_organizations and 20261007T0359_migration.
-- Safe to run more than once.
--
-- Run:
--   docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db \
--     -v ON_ERROR_STOP=1 < database/migrations/004_organizations.sql
--

BEGIN;

CREATE TABLE IF NOT EXISTS public.organizations (
    id UUID DEFAULT gen_random_uuid() NOT NULL,
    name VARCHAR(200) NOT NULL,
    type VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'active' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),

    CONSTRAINT organizations_pkey PRIMARY KEY (id),
    CONSTRAINT organizations_name_key UNIQUE (name),
    CONSTRAINT ck_organization_type_v1 CHECK (type IN ('college', 'company')),
    CONSTRAINT ck_organization_status_v1 CHECK (status IN ('active', 'inactive'))
);

-- Members of an organization that an admin suspended. user_table says which
-- account table user_id belongs to, so there is no foreign key.
CREATE TABLE IF NOT EXISTS public.organization_suspended_members (
    id UUID DEFAULT gen_random_uuid() NOT NULL,
    organization_id UUID NOT NULL,
    user_id UUID NOT NULL,
    user_table VARCHAR(50) NOT NULL,
    suspended_at TIMESTAMPTZ DEFAULT now(),

    CONSTRAINT org_suspended_members_pkey PRIMARY KEY (id),
    CONSTRAINT uq_org_suspended_user UNIQUE (organization_id, user_id)
);

ALTER TABLE public.organisation
    ADD COLUMN IF NOT EXISTS organization_id UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_organisation_organization_id'
    ) THEN
        ALTER TABLE public.organisation
            ADD CONSTRAINT fk_organisation_organization_id
            FOREIGN KEY (organization_id) REFERENCES public.organizations (id)
            ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS organisation_organization_id_idx
    ON public.organisation (organization_id);

COMMIT;
