-- IPAM tables: sites, blocks, and the commit log.

CREATE TABLE sites (
    id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name  text NOT NULL UNIQUE,
    code  text UNIQUE,                       -- a short code, for example HQ
    kind  text NOT NULL DEFAULT 'office',    -- office, data center, azure region, other
    notes text NOT NULL DEFAULT ''
);

CREATE TABLE blocks (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cidr        cidr NOT NULL UNIQUE,
    parent_id   bigint REFERENCES blocks (id), -- the block it sits inside; empty for a root block
    name        text NOT NULL,
    state       text NOT NULL DEFAULT 'used' CHECK (state IN ('used', 'reserved')),
    site_id     bigint REFERENCES sites (id),
    location    text CHECK (location IN ('azure', 'on-prem')),
    visibility  text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
    usage       text NOT NULL DEFAULT 'internal' CHECK (usage IN ('internal', 'external')),
    owner       text NOT NULL DEFAULT '',     -- owner team
    vlan        integer CHECK (vlan BETWEEN 1 AND 4094),
    gateway     inet,
    description text NOT NULL DEFAULT '',
    -- Blocks side by side under the same parent may never overlap.
    -- Checked when a commit finishes, so one commit can rearrange blocks safely.
    CONSTRAINT blocks_no_overlap EXCLUDE USING gist (
        (COALESCE(parent_id, 0)) WITH =,
        cidr inet_ops WITH &&
    ) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX blocks_parent ON blocks (parent_id);

CREATE TABLE commits (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    message    text NOT NULL CHECK (message <> ''),
    author     text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- One row per change inside a commit, with the values before and after.
CREATE TABLE commit_changes (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    commit_id bigint NOT NULL REFERENCES commits (id),
    action    text NOT NULL,   -- add-block, change-block, remove-block, add-site
    subject   text NOT NULL,   -- the CIDR or site name it is about
    before    jsonb,
    after     jsonb
);
CREATE INDEX commit_changes_commit ON commit_changes (commit_id);
