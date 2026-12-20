# What NetLedger Intelligence does

An engineer can start with an IP, a device or a symptom. The workbench can identify
a subnet and owner, follow a recorded path, suggest checks, compare a scan with
the allocation plan, explain a change or examine a previous incident.
These are investigations over synthetic records. No probes are sent to a network.

## Three ways to demonstrate it

1. **Look up a fact.** Ask who owns 172.24.10.45 and click **Inspect records**.
   The most specific block has an ownership link to Physical Security.
2. **Ask in different words.** Select **Surveillance**. Compare the empty direct
   lookup with **Generate explanation** or **Combine evidence**. Expand the evidence
   and check the CCTV allocation. The search lists show exactly what was added.
3. **Change the source.** Follow the [live edit exercise](demo-scenarios/live-edit.md).
   Watch a new IPAM commit become a verified publication. Ask about the new
   allocation and follow its relationships in the graph.

The standalone project includes its own NetLedger source, PostgreSQL volume and
Docker network. Its only link to Week 1 is the origin of the copied source code.
Start with the [architecture](02-architecture.md) or [setup](03-setup.md).
