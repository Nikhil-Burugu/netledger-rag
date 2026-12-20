-- A fresh database must never reuse another installation's two staging slots.
CREATE TABLE sync_identity (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    scope uuid NOT NULL DEFAULT gen_random_uuid()
);
INSERT INTO sync_identity DEFAULT VALUES;
