# Three CCTV investigations in NetLedger Intelligence

[Google Docs report](https://docs.google.com/document/d/1QtlQTJwIc0lnhTnigCqlAIQSqB39egc4Qhk_cOB4I8g/edit?tab=t.0) · [Illustrated walkthrough](walkthrough.md) · [PDF report](NetLedger-CCTV-project.pdf) · [Editable Word report](NetLedger-CCTV-project.docx) · [Watch or download the demo](NetLedger-CCTV-demo.mp4) · [Download timed captions](NetLedger-CCTV-demo.srt)

The recording runs 3 minutes 53 seconds. It shows the synthetic Week 2 application in Chromium. The narration is synthetic. The screen capture is edited for pacing, with extra reading time on key records. The closing chart uses the [ten-question comparison](https://github.com/Nikhil-Burugu/netledger-rag/blob/main/reports/week2-semantic.json).

| Start | Demonstration | Watch for |
|---|---|---|
| 00:00 | Camera owner | Rust resolves the IP. The graph connects the allocation to Physical Security and Branch North. |
| 00:43 | Surveillance | Direct inspection finds no records. Graph search ranks block-29 third and Pinecone ranks it first. |
| 01:30 | Live IPAM change | The parent /16 has no owner. Create the Branch South /24, commit and watch synchronization. |
| 02:37 | Verify the new subnet | Repeat the same lookup. The new /24 wins. |
| 02:52 | Loading docks | A natural-language question retrieves block-38. Verify the stored description and Commit 14. |
| 03:25 | Review | How Codex supported the build and how the three retrieval methods compared. |

## Replaying the demonstration

The recording begins with 34 blocks. Commit 14 added 172.24.11.0/24 to this installation. It is already available for the address and loading-dock questions. To reproduce the transition on a fresh course instance, follow the recorded steps. A fresh database can assign different record IDs and version numbers. Never add the same prefix twice.

## Narration

**00:00 · Camera owner**

A camera has stopped responding. Who owns its network? I built NetLedger Intelligence to help engineers investigate that question using synthetic network records.

**00:10 · Look up a single address**

I start with the camera’s IP address and click Inspect records. Rust checks which networks contain it. Python chooses the most specific one and finds Physical Security at Branch North.

**00:22 · Check the relationships**

Here is the same address in the knowledge graph. Follow the links from the subnet to its gateway, VLAN, site and owner. These relationships come from the verified Neo4j graph.

**00:33 · Trace the original change**

Why was the subnet created? Commit four records a camera deployment for the office expansion. We already have the answer. This lookup needs no language model.

**00:43 · Search without an address**

Now imagine the ticket says only surveillance cameras. Which network supports them? Without an address or a recognized name, direct inspection returns no match.

**00:54 · Find the subnet by meaning**

Generate explanation starts a LangGraph workflow. Mistral turns the question into a list of numbers called an embedding. Pinecone compares that embedding with the stored records. The answer identifies Branch North and VLAN 210.

**01:07 · Compare the rankings**

Look at block twenty nine. The graph search ranks it third. Pinecone ranks it first. The combined search puts it first, even though the engineer never supplied an address.

**01:18 · Read the cited source**

LangChain sends selected evidence through OpenRouter. Langfuse traces the run. The app checks the citation IDs. Opening the source lets us verify the answer against the actual record.

**01:30 · Establish a baseline**

Next, we need cameras at the Branch South loading docks. Watch the address ending in eleven dot forty five. Only the broader parent network covers it. Its owner and site are missing.

**01:41 · Add the warehouse network**

Let’s fix that in the IP address inventory. This is the separate course installation.

**01:47 · Create a new allocation**

I add a new slash twenty four for Branch South. I set the owner to Physical Security and mark the network as used.

**01:55 · Record what the network is for**

I choose VLAN 211 and enter the gateway. The description mentions the warehouse and loading docks. Those words will help another engineer find this allocation.

**02:05 · Review one pending change**

The new block is still pending. I review the prefix and record the change ticket and the reason for the work.

**02:13 · Commit the allocation**

Go saves the allocation and a synchronization event in the same PostgreSQL transaction.

**02:19 · Update both stores**

The Python worker updates an inactive copy of the graph and checks the relationships. It asks Mistral to embed uncached text, then verifies the matching records in Pinecone.

**02:31 · Publish a verified version**

Version eight is now live. Both counts read thirty five. Only four new records needed embeddings.

**02:37 · Repeat the address lookup**

I ask the original question again. This time the more specific subnet wins and the lookup returns Physical Security at Branch South.

**02:46 · Confirm the new links**

The graph also shows the new gateway, the owning team and the change that created this subnet.

**02:52 · Ask about the loading docks**

Now I remove the address from the question. Which network supports cameras at the loading docks?

**02:59 · Find the newly published subnet**

This time, both graph search and Pinecone rank the new subnet first. The generated answer cites block thirty eight at Branch South.

**03:09 · Verify the warehouse description**

Here is the source. The loading docks are in the description we just entered. The system used fresh evidence without retraining the language model.

**03:18 · Check the reason for the change**

I can also ask why this network was created. Commit fourteen links the new subnet to the warehouse expansion.

**03:25 · How the application was built**

I used Codex to build the provider connections and test what happens when a synchronization fails. One early answer cited internal links. I restricted the citations to records that the engineer can open.

**03:37 · What the evaluation measured**

On ten course questions, graph search was stronger on relationships. Vector search found more troubleshooting guidance. The combined method found all the labeled evidence in the first five results. We still need to check each generated claim.
