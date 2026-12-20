-- Turns on a PostgreSQL add-on that lets the database itself refuse overlapping IP blocks.
-- The IPAM tables (Phase 1) use it.
CREATE EXTENSION IF NOT EXISTS btree_gist;
