-- Whether a block's VLAN carries data or voice, so the Lookup screen can search by either.

ALTER TABLE blocks
    ADD COLUMN vlan_type text CHECK (vlan_type IN ('data', 'voice')),
    ADD CONSTRAINT blocks_vlan_type_needs_vlan CHECK (vlan_type IS NULL OR vlan IS NOT NULL);
