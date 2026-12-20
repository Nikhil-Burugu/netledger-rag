# Organizational knowledge for network engineers

**Research archive · Synthetic data · Outside the Week 2 course application**

An engineer who identifies an affected network still needs to know who owns the
service, which change decision applies and where to find the approved procedure.
This early prototype explores those questions using fictional people, teams,
projects, tools, skills, decisions and runbooks.

The course application does not load this folder. Its IPAM synchronization,
Neo4j graph, Pinecone index, demo scenarios and evaluation scores are unchanged.
The files here describe a possible future knowledge source. There is no active
connector to NetLedger or an enterprise directory.

## Preserved files

| File | Contents |
|---|---|
| [network_ops.json](network_ops.json) | 27 entities, 34 relationship facts with source references and 10 questions with expected evidence IDs |
| [network_ops.yaml](network_ops.yaml) | Original proposal for hybrid retrieval, graph depth 2 and five ranked results |

Both files are exact copies. The YAML retains the original project-relative
path `data/network_ops.json`. In this archive the JSON sits beside the YAML.
For a future experiment, point a separate loader at the adjacent JSON file.
The format uses `entities` and `facts`. The course loader expects `nodes`
and `edges`, so it cannot consume this file directly.

## Try tracing one answer

> Which team owns Cedar Gateway, who leads it and which runbook covers connectivity?

| Finding | Evidence in the JSON |
|---|---|
| Cloud Operations owns Cedar Gateway | `f23` links the team to the project through `OWNS` |
| Omar Patel leads the project | `f08` links the person to the project through `LEADS` |
| The Cloud Runbook documents connectivity checks | `f31` links the document to the project through `DOCUMENTS` |

These three facts establish the recorded owner, lead and relevant document.
They do not establish who is on call, whether the runbook is current or
whether a network incident is in progress. Each requires a separate source.

## Future enterprise use

For a future pilot, start with one service and an approved, read-only service
catalog. A network engineer could enter an IP, follow its allocation to a service,
then retrieve the accountable team, escalation procedure and design decision.
The sample contains no IP-to-service mapping. Creating and verifying that link
is the first integration task.

| Question | Proposed source | Evidence to retain |
|---|---|---|
| Which service uses this allocation? | IPAM and the service catalog | Allocation ID, service ID and mapping validity dates |
| Who owns the service and who is on call? | Service ownership registry and duty roster | Team ID, escalation role and active shift |
| Why was this design chosen? | Approved architecture decisions and change records | Decision ID, approval status, effective date and superseding decision |
| What should I check next? | Versioned operations runbooks | Document ID, version, section, review date and source link |

Join records through verified identifiers scoped to the organization. A shared
name or a similar embedding is insufficient proof of ownership. Traverse
confirmed relationships for responsibility and approvals. Use semantic search
to find relevant passages in permitted documents. Cite the underlying records
and flag missing, expired or conflicting evidence.

## How to evaluate a separate pilot

1. Build a separate importer and isolated test stores. Preserve each fact ID,
   subject, relation, object, source and section so an engineer can verify it.
   Keep `questions` and `gold` out of the index and model input.
2. Compare graph, vector and combined retrieval on the ten archived questions.
   Measure expected fact coverage in the first five results and review whether
   each claim follows from its citations. Report results separately from Week 2.
3. Test owner changes, expired runbooks, missing service links and conflicting
   approvals. The assistant should explain what remains unknown.
4. Before using corporate data, enforce caller and tenant permissions before
   retrieval and again when presenting sources. Isolate indexes, caches and
   traces by customer. Test with identical project names in two tenants and
   verify that neither can retrieve the other's records. Use approved model
   endpoints and limit personal information in logs.

The first useful milestone is a cited handoff from a synthetic allocation to
the correct service team and procedure, with an explicit unknown result when
the mapping is absent.
