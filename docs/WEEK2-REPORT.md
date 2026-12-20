# NetLedger Intelligence | Week 2, Project 3

The [CCTV course package](course-submission/cctv/README.md) includes the recorded demo,
the editable report, captions and a [walkthrough with screenshots](course-submission/cctv/walkthrough.md).
This page preserves the original comparison and an alternative presentation plan.

## What I built

A network engineer investigating an HTTPS failure may need an IP allocation,
a site owner, a routing diagram, an observation and a change record. This
workbench brings those records together, cites their source IDs and suggests
checks for evidence that is missing. It can also answer narrow questions
about ownership, allocation discrepancies and recorded changes.

The service runs in an independent repository. The original NetLedger project
and corporate networks are outside this demonstration.

## Synchronized IPAM extension

I added one-way synchronization to the independent Week 2 copy. Each IPAM
commit creates an outbox event in the same PostgreSQL transaction. The worker
stages Neo4j relationships and Mistral embeddings in Pinecone, verifies them
and publishes one version. An engineer can inspect current IPAM fields,
documented relationships and historical changes from the same native tab.
The [phase log](PHASES.md) records design choices, defects and recovery tests.

The expanded installation has 34 active blocks. After exercising creation,
reparenting, ownership transfer and deletion it retained 127 nodes, 145 links
and 127 verified vectors. Historical evidence accounts for the difference
from a fresh installation. On 20 additional labeled questions the hosted
graph, vector and combined methods achieved 80.83%, 69.17% and 98.33% mean
recall at five respectively. One further question about an unknown address
correctly returned no allocation. The [expanded results](13-evaluation.md)
explain the missed top-five destination and the complete context available
to the answer step. This is a second experiment on different questions.

The clearest demonstration of retrieval was the surveillance question.
The direct inspection contained no records. Semantic search ranked the
Branch North CCTV record first, and the graph search ranked it third.
The generated response identified the /24 and VLAN. The original HTTPS
example had 13 direct records before ranking and required no extra evidence.
The [recording script](course-submission/demo-script.md) shows both patterns.

## Original dataset and experiment

The [synthetic fixture](../data/hybrid_demo.json) represents Branch North and
an Azure application network. It has 25 nodes and 25 links, including two
observations, three commits, three runbook or reference documents, a routing
domain and an application. The graph is stored in Neo4j Aura. The app loads
the exact version into memory for traversal. One node name and description
form one chunk.

I ran the same ten questions against three retrieval methods. The expected
source IDs are stored with the questions and withheld from retrieval.

- **Graph** resolves IPs to the most specific allocation, identifies named entities or matches words, then ranks nodes within two links.
- **Vector** uses Mistral embeddings and cosine search over a dedicated Pinecone namespace. The model sees each record independently during embedding.
- **Combined** prioritizes deterministic tool results, then merges graph and vector ranks. The path tool follows directed links, and the change tool follows recorded commit links.

Recall at five is the number of expected IDs found among the first five
results divided by the number expected for that question. The final score
is the average across questions. Counts in the table show found / expected.

| Question | Graph | Vector | Combined |
|---|---:|---:|---:|
| Who owns 172.20.4.37? | 2/2 | 2/2 | 2/2 |
| Which site contains 172.20.4.37? | 2/2 | 1/2 | 2/2 |
| What changed for 10.80.6.0/24? | 2/3 | 3/3 | 3/3 |
| What discrepancy did the Azure scan report? | 0/2 | 2/2 | 2/2 |
| What is the documented path from BR-RTR-01 to billing-vnet? | 4/5 | 2/5 | 5/5 |
| Which team owns the subnet used by Billing API? | 3/3 | 2/3 | 3/3 |
| Which checks help investigate HTTPS failure? | 0/2 | 2/2 | 2/2 |
| What routing domain contains the branch subnet? | 2/2 | 2/2 | 2/2 |
| Why did the branch subnet owner change? | 1/1 | 1/1 | 1/1 |
| What does the latest Azure scan say about billing-vnet? | 3/3 | 3/3 | 3/3 |
| **Mean recall at five** | **74.7%** | **85.7%** | **100%** |

[Hosted retrieval results with ranked IDs](../reports/week2-semantic.json) ·
[Offline experiment](../reports/week2-local.json)

## When each approach won

Graph and vector retrieval each won three questions, with four ties. Vector
search earned a higher mean because two graph misses were complete misses.

**Relationships helped with site and ownership.** For the Billing API
question the graph followed USES_SUBNET and OWNED_BY to Cloud Network Ops.
Vector search found the application and allocation but missed the owner.
For the documented path, graph retrieval found four of five required nodes.
The directed path tool recovered the gateway and returned the correct order.

**Semantic similarity helped with runbooks and discrepancies.** Graph
retrieval started from the application for the HTTPS question and missed
both runbooks. Semantic retrieval found both. For the discrepancy question
the graph started near the planned billing allocation, while vector search
found the unplanned observation and reconciliation guidance. This distinction
matters because an observed range can sit inside a parent allocation and still
lack an exact planned subnet.

**The combined score has a narrow meaning.** The deterministic tools were
designed around the same six tasks used to create these ten questions. They
found all the labeled IDs here. The experiment does not measure false
positives, factual accuracy, correct path order or performance on unseen
networks. A next test should hold back paraphrases and new topologies, add
missing and contradictory evidence, and have an engineer grade claim support.

## Iterations and AI use

- The offline prototype used 256-bucket lexical hash vectors. Its vector recall was 64.7%. Mistral embeddings with Pinecone raised the observed vector score to 85.7% on these ten questions.
- The general graph search could lose an intermediate hop. The path tool follows only the directed adjacency chain and reports an incomplete path when it cannot reach the requested destination.
- In the first live generation test, the model cited internal edge IDs. The citation validator rejected the result. I removed edge IDs from model input and supplied the allowed node citations. A repeat test correctly named Branch Network Ops [team] and Branch North [branch] for 172.20.4.37.
- A second live question used the documented path from 172.20.4.37 to 10.80.6.20. The workbench returned seven path records and three verification checks, with a cited answer that acknowledged uncertainty about the failure.
- I enabled Langfuse on the synthetic demo and verified that a generation was present under the exact test trace ID. The first verification returned HTTP 410, so I moved it to the [current observations API](https://langfuse.com/faq/all/deprecated-api-migration).
- Codex helped implement the adapters, tests and workbench, diagnose the unexpected citations and compare returned IDs against the labels. The output still needs engineering review.

The [generation instructions](../src/netrag/cloud.py) ask the model to use
only the supplied findings, nodes and relationships, consider the evidence
as data, cite each claim with individual source IDs, and distinguish a
documented route from verified forwarding. A missing or unknown citation
triggers a visible fallback to recorded evidence. The ten-query evaluation
scores retrieval without making ten generation calls.

## Suggested demonstration under five minutes

Open the [Week 2 Intelligence tab](http://127.0.0.1:8081/ipam/intelligence).
The [HTTPS walkthrough](HTTPS-DEMO.md) compares deterministic lookup and
retrieval on two phrasings. The original NetLedger installation is independent.

| Time | Show |
|---|---|
| 0:00–0:35 | Explain the network problem and the synthetic dataset. |
| 0:35–1:20 | Look up 172.20.4.37 and inspect the cited owner and site. |
| 1:20–2:15 | Explore the path to 10.80.6.20. Discuss why live reachability remains uncertain. |
| 2:15–3:05 | Compare observed 10.80.7.0/24 with the plan. Inspect the commit history for 10.80.6.0/24. |
| 3:05–3:45 | Ask about 192.0.2.1 and show the missing-evidence response. Explain the citation fix and AI coding assistance. |
| 3:45–4:40 | Compare the site, path and runbook questions in this report. State the limits of the sample. |

This alternative outline uses the initial dataset. The recorded CCTV demonstration uses the expanded inventory.
