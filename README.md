# NetLedger Intelligence

Investigate an IP, follow an intended route or ask about a symptom using
NetLedger's own IPAM records. The **IPAM → Intelligence** tab runs in this
independent Week 2, Project 3 copy. It includes the Go server, React UI,
PostgreSQL database, Rust membership tool and Python retrieval service.
The original NetLedger checkout and database are independent.

[Start here](docs/01-project-overview.md) · [Demo scenarios](docs/09-demo-scenarios.md) · [Course report](docs/WEEK2-REPORT.md) · [Phase log](docs/PHASES.md)

**[Watch the three CCTV demos](docs/course-submission/cctv/README.md)** or follow the
[illustrated walkthrough](docs/course-submission/cctv/walkthrough.md). In 3 minutes
53 seconds, follow a camera IP to its owner, find a subnet by description
and watch a new IPAM allocation become searchable in Intelligence.

## Run locally

Open Docker Desktop and PowerShell in the repository root. No provider keys
are needed for the default profile.

~~~powershell
.\workbench.ps1 start
.\workbench.ps1 test
.\workbench.ps1 evaluate
~~~

Open [NetLedger Intelligence](http://127.0.0.1:8081/ipam/intelligence).
A fresh demo has 34 synthetic IPAM blocks. Wait for **Synchronized**.

1. Choose **Camera owner** in the demo selector and inspect 172.24.10.45.
   Follow the block into Lookup or search for the IP in **Knowledge Graph**.
2. Choose **Surveillance**. Compare direct inspection with **Combine evidence**
   locally or **Generate explanation** in cloud mode. See what retrieval added.
3. Follow the [live edit](docs/demo-scenarios/live-edit.md) and watch the
   **Synchronization** view. Only committed changes enter the worker queue.
   Re-run the question to see the latest verified version.

![CCTV subnet, gateway, site, parent, VLAN, creation commit and owner](docs/screenshots/netledger-graph.png)

The dashboard shows outstanding work and the active version. A worker failure
leaves the previous verified publication available. The application never probes
network devices. All paths, scan observations and incidents are synthetic.
There is no sign-in. Keep the demo on loopback and use fictional inputs only.
Stop with `.\workbench.ps1 stop` to retain the database volumes.

## Connect cloud services

The cloud profile indexes committed records, including owners, descriptions and
commit messages, even when no one asks a question. Use dedicated demo resources.
Only create the local settings file if it is missing.

~~~powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
~~~

| Private setting | Purpose |
|---|---|
| MISTRAL_API_KEY | Embed changed text and questions using mistral-embed |
| PINECONE_API_KEY, PINECONE_INDEX | Dedicated dense 1,024-dimensional cosine index |
| OPENROUTER_API_KEY, OPENROUTER_CHAT_MODEL | Generate a cited answer with the configured model |
| AURA_URI, AURA_USER, AURA_PASSWORD | Optional Neo4j Aura database. Leave blank to use local Neo4j |
| LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL | Optional project keys and region. LANGFUSE_TRACING=true can export questions, evidence and answers |

The standard Aura download fields NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD
and NEO4J_DATABASE also work. Use one set. The launcher mounts .env only for
cloud integrations and reads the non-secret template for Compose interpolation.
Keep .env out of Git, screenshots, shared files and reports.

~~~powershell
.\workbench.ps1 build
.\workbench.ps1 check -Cloud
.\workbench.ps1 start -Cloud
.\workbench.ps1 doctor -Cloud
.\workbench.ps1 evaluate -Cloud
.\workbench.ps1 smoke -Cloud
~~~

These commands assume an existing Pinecone index. If you need a new index,
start the local profile first, explicitly set PINECONE_CREATE_INDEX=true in
.env and run `.\workbench.ps1 seed -Cloud` before cloud startup. This can
create an AWS us-east-1 serverless index and write the separate 25-node
baseline. Restore false afterwards. Provider operations can consume credits.
The live worker uses its own scoped slots. Normal edits require no reseed
or restart. Use start again after changing credentials or switching profiles.

The [standalone workbench](http://127.0.0.1:8000/), [API docs](http://127.0.0.1:8000/docs)
and [local Neo4j Browser](http://127.0.0.1:7474/) are also available. Local
Neo4j starts with demo username neo4j and password local-demo-password.
Use `.\workbench.ps1 mcp` for five read-only tools over stdio.

## Documentation

| Topic | Guides |
|---|---|
| Design | [Architecture](docs/02-architecture.md) · [Decisions](docs/DESIGN.md) · [Code guide](docs/code-guide/README.md) |
| Operations | [Setup](docs/03-setup.md) · [Dashboard](docs/10-operations.md) · [Troubleshooting](docs/14-troubleshooting.md) |
| Data | [Model](docs/04-data-model.md) · [Synchronization](docs/05-synchronization.md) · [Neo4j](docs/06-neo4j.md) · [Vectors](docs/07-vectors.md) |
| Investigations | [Retrieval](docs/08-retrieval.md) · [HTTPS](docs/HTTPS-DEMO.md) · [API and MCP](docs/11-api-and-mcp.md) |
| Verification | [Tests](docs/12-testing.md) · [Evaluation](docs/13-evaluation.md) · [Hosted results](reports/expanded-cloud.json) · [Local results](reports/expanded-local.json) |
| Course | [Recording script](docs/course-submission/demo-script.md) · [Milestones](docs/PLAN.md) · [Changelog](CHANGELOG.md) |
