-- Owned by the Week 2 database. One event per IPAM commit, including bulk edits.
CREATE TABLE sync_outbox (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    commit_id bigint UNIQUE REFERENCES commits(id),
    reason text NOT NULL DEFAULT 'commit',
    state text NOT NULL DEFAULT 'pending' CHECK (state IN
        ('pending','processing','partial','retrying','failed','synchronized','superseded')),
    attempts integer NOT NULL DEFAULT 0,
    ready_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    error text,
    revision text
);
CREATE INDEX sync_ready ON sync_outbox(state, ready_at);
CREATE FUNCTION queue_intelligence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO sync_outbox(commit_id) VALUES (NEW.id);
    RETURN NEW;
END $$;
CREATE TRIGGER sync_on_commit AFTER INSERT ON commits
FOR EACH ROW EXECUTE FUNCTION queue_intelligence();
INSERT INTO sync_outbox(commit_id, reason) SELECT id, 'backfill' FROM commits ORDER BY id;

-- A single publication changes the active graph and vector slot together.
CREATE TABLE sync_live (
    profile text PRIMARY KEY,
    slot text NOT NULL,
    version bigint NOT NULL,
    revision text NOT NULL,
    published_at timestamptz NOT NULL DEFAULT now(),
    payload jsonb NOT NULL,
    metrics jsonb NOT NULL
);
CREATE TABLE sync_embeddings (
    digest text PRIMARY KEY,
    embedding real[] NOT NULL
);
CREATE TABLE sync_slots (
    slot text PRIMARY KEY,
    manifest jsonb NOT NULL
);
CREATE TABLE demo_migrations (name text PRIMARY KEY);
