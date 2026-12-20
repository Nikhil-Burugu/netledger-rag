-- VLAN types become a list you can add to (Data, Voice, Printer, IoT and so on) instead of a fixed pair.
-- A type keeps the capitals you type, but two types may not differ only in capitals.

CREATE TABLE vlan_types (
    name text PRIMARY KEY CHECK (btrim(name) <> '')
);
CREATE UNIQUE INDEX vlan_types_any_case ON vlan_types (lower(name));
INSERT INTO vlan_types (name) VALUES ('Data'), ('Voice');

ALTER TABLE blocks DROP CONSTRAINT blocks_vlan_type_check;
UPDATE blocks SET vlan_type = initcap(vlan_type) WHERE vlan_type IS NOT NULL;
ALTER TABLE blocks ADD CONSTRAINT blocks_vlan_type_known FOREIGN KEY (vlan_type) REFERENCES vlan_types (name);
