# Where RAG helps

Select **Surveillance**. Inspect records runs deterministic tools. Without
a literal IP, recognized entity or trigger it produces no direct result.
Generate explanation runs a LangGraph workflow with a retrieval step and a
generation step. First, the graph search finds candidate records within two
links of matching names, IPs or shared words. Mistral embeds the question
and Pinecone returns five nearby records. On the hosted run the CCTV block
ranked third on the graph and first in Pinecone.

The merge preserves direct records first. For each other candidate it adds
1 / (10 + rank) across the two lists. Current questions filter out retired
and change search hits unless the wording asks for history. The first five
form the ranked result. Longer directly cited paths remain available to the
model. See the actual lists under **What retrieval added**.

LangChain sends the question, findings, selected nodes and their connecting
edges to OpenRouter. The model can summarize this evidence. The validator
rejects missing or unknown source IDs. A valid ID alone cannot prove a
sentence true. Review the source text before acting. Explicitly unknown
addresses and incomplete requested paths stop generation.

For a counterexample, both runbooks and every hop are already present for
the direct [HTTPS failure](HTTPS-DEMO.md). Generating an explanation adds
a summary and no additional source records in that case.
