# Following a graph relationship

Open **Knowledge Graph** and type 172.24.10.45. Choose the most specific
prefix. An arrow points from the subject to the target of a relationship.
Select Physical Security to see the reverse view. Select the incoming commit
to read the recorded reason for creating the allocation.

For a database-level check use the active slot returned by GET /sync in
the configured Neo4j database. Bind it as the Cypher parameter $slot.
The local browser and Aura are separate databases.

~~~cypher
MATCH (b:NLWeek2 {revision: $slot, name: '172.24.10.0/24'})
      -[r:NL_WEEK2_LINK]->(n:NLWeek2 {revision: $slot})
RETURN b.name AS prefix, r.rel AS relationship, n.name AS target
ORDER BY relationship
~~~

Logical types live in kind and rel. The revision property in Neo4j identifies
the slot. The API's revision is a content digest. Counts over every NLWeek2 node
can include a previous slot and the original experiment. Compare the active
slot only. The worker verifies the logical node and edge digest after writes.
