# From IPAM to a knowledge graph

| Input | Representation | How to check |
|---|---|---|
| blocks.id, cidr, name, state, description | Block with source ID, prefix and display label | Search for 172.24.10.45 |
| blocks.parent_id | Parent CONTAINS child | Follow the incoming link to 172.24.0.0/16 |
| owner and site_id | OWNED_BY Team and IN_SITE Site | Follow Physical Security and Branch North |
| vlan, vlan_type, gateway | HAS_VLAN, PURPOSE, HAS_GATEWAY | Check 210, CCTV and 172.24.10.1 |
| commits and commit_changes | Commit CHANGED Block or Retired | Inspect CHG-10452 and its timestamp |
| Reference data | Device, VNet, VRF, Application, Document, Observation and Incident | Trace the two HTTPS examples |

Block change records receive individual IDs because one commit may edit several
prefixes. Non-block changes retain their commit message. For a deleted prefix,
the prior state and its changes remain linked to a retired record. Reusing the
prefix starts a new lifetime. Four example addresses retain stable citation
aliases for the original HTTPS scenario.

[Projection code](../src/netrag/projection.py) excludes author names, credentials
and unrelated tables. Descriptions, owners and commit messages can contain
arbitrary text. Use invented values only. Device paths, scans and incidents are
curated [training records](../data/topology.json), independent of IPAM edits.
A changed gateway field does not discover a new route.
