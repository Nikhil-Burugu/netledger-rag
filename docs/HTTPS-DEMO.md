# NetLedger Intelligence | An HTTPS investigation

Open [NetLedger → IPAM → Intelligence](http://127.0.0.1:8081/ipam/intelligence).
Use the Week 2 cloud profile. Each question starts fresh. Cloud generation
uses provider credits and can send synthetic evidence to Langfuse when tracing is on.

## 1. Start with what the network records can tell you

Select **HTTPS failure** and **Inspect records**. The initial screen also
performs this read automatically. It calls the internal tools through the
Go server and FastAPI, without a model call.

> Why can 172.20.4.37 not reach 10.80.6.20 over HTTPS?

- Rust tests IP membership. Python picks the most specific matching subnets. Branch Network Ops owns the source allocation, and Cloud Network Ops owns the destination allocation.
- The Neo4j snapshot links the source subnet to its gateway and the destination to its virtual network. The path tool follows directed DOCUMENTED_NEXT links. The seven records include both endpoint subnets.
- A Python keyword rule includes the routing and HTTPS verification runbooks. You can expand them to read the source text.

~~~text
172.20.4.0/24 → BR-RTR-01 → WAN-HUB-01 → AZ-GW-01 → AZ-FW-01 → billing-vnet → 10.80.6.0/24
~~~

This is a documented path. The application did not send a packet, inspect a
running device or check the outcome of a firewall rule.

Select **Generate explanation**. In the recorded cloud run the direct tools
already supplied 13 records, including both runbooks. The model summarized them
with citations. **What retrieval added** showed zero extra records. The ranking
logic puts tool records first and keeps all directly referenced records for the
answer even when there are more than five. Additional search results can only
fill open places in the first five.

## 2. Ask the troubleshooting question in the engineer's own words

Select **Firewall checks** and click **Inspect records**.

> What should I verify before blaming the firewall for a failed secure web connection?

The direct rules found zero records. This wording contains neither an IP
nor a recognized trigger like “HTTPS” or “TCP 443”. It also does not name a
specific device. The next operation searches the snapshot for this new
question, without carrying over the earlier endpoints.

Select **Generate explanation**. Open **What retrieval added** and **Retrieved guidance**.
The following IDs were observed during the hosted verification. Future rankings may vary.

| Method | Ranked IDs | Relevant evidence |
|---|---|---|
| Direct tools | None | No match |
| General graph search | fw, policy, gw, vnet, drift | Firewall and HTTPS verification runbook |
| Mistral embeddings and Pinecone | policy, fw, route, gw, c1 | Both the HTTPS and hybrid routing runbooks |
| Combined evidence | fw, policy, gw, route, vnet | Both runbooks and graph context |

The important ID is **route**. Only the vector list found it in the first five.
It says to verify the source routing domain and effective route before
investigating security policy. **policy** says to check effective rules and
flow logs for TCP 443. LangChain sends the question and selected records to
the model through OpenRouter. LangGraph runs retrieval and generation. Langfuse
records the instrumented workflow when enabled. The citation check verifies
that cited IDs exist within the selected evidence.

## 3. Explain the result like a network engineer

> The diagram tells me which devices are on the intended path. The second
> question retrieved an extra routing procedure that I would have missed if
> I had only searched for the firewall. I would first confirm the effective
> route in the source VRF and check the return path. I would then correlate
> the failing connection with the firewall policy and TCP 443 flow logs.
> I still need current evidence before assigning a root cause.

The general guidance question does not identify a failing device. Even if
the answer names the sample firewall, its presence in search results cannot
place a particular connection on that device. To verify the actual failure,
use current route and flow evidence for the relevant endpoints and timestamp.

## Boundaries

The IPAM and Intelligence views share the Week 2 NetLedger shell. The new
PostgreSQL volume and the separately seeded graph have matching demo
endpoints. Edits in Blocks do not automatically update the graph. No data
from the original NetLedger installation is accessed. The two examples here
are a qualitative demonstration, separate from the ten scored questions in
the [project report](WEEK2-REPORT.md).
