# NetLedger Intelligence

A read-only network investigation workbench for Week 2, Project 3. The app uses
25 synthetic records, 25 relationships and ten labeled questions. It runs in
its own repository. No connection to the original NetLedger database is required.

## Start on Windows

Open Docker Desktop and PowerShell in this folder. The local profile needs no keys.

~~~powershell
.\workbench.ps1 start
.\workbench.ps1 test
.\workbench.ps1 evaluate
~~~

Open [NetLedger → IPAM → Intelligence](http://127.0.0.1:8081/ipam/intelligence).
The Week 2 copy has its own React front end, Go server and private PostgreSQL
volume. Its port is 8081. The original Week 1 application and database stay
independent. The standalone [workbench](http://127.0.0.1:8000/), [FastAPI docs](http://127.0.0.1:8000/docs)
and [local Neo4j Browser](http://127.0.0.1:7474/) remain available in local mode.
For the local Neo4j database the demo username
is neo4j and the initial password is local-demo-password. Keep this demo on
loopback. To stop it, run `.\workbench.ps1 stop`. This preserves the database volume.

**Inspect records** runs the direct Python and Rust tools against the loaded
snapshot. **Generate explanation** runs the full cloud workflow when started
with -Cloud. The local equivalent is **Combine evidence**. The comparison
shows how much additional evidence the two search methods contributed.
See the [HTTPS demo walkthrough](docs/HTTPS-DEMO.md).

The IPAM copy supports demo edits. These changes do not refresh the read-only
Intelligence graph. The two demo endpoints have matching seed records. A link
from a block in the evidence opens its corresponding IPAM Lookup screen.

Try these questions in the Intelligence tab.

- Who owns 172.20.4.37 and which site uses it?
- What discrepancy did the Azure scan report?
- What changed for 10.80.6.0/24?
- Why can 172.20.4.37 not reach 10.80.6.20 over HTTPS?
- Who owns 192.0.2.1? This address is outside the dataset.

The path shows recorded links only. Review the evidence and checks before
drawing conclusions. The app never contacts network devices.

## Connect cloud services

Keep credentials on your machine. Create the private file only if it is missing.

~~~powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
~~~

Fill in the following fields in .env. The launcher selects the profile using
the -Cloud switch, even if the template's RAG_PROFILE line still says local.
The local profile never mounts .env. The cloud overlay mounts it as a Docker
Compose file secret. The file is still plaintext on disk.

| Field | Use |
|---|---|
| MISTRAL_API_KEY | Create 1,024-dimensional mistral-embed vectors |
| OPENROUTER_API_KEY | Generate a cited answer using the configured chat model |
| PINECONE_API_KEY, PINECONE_INDEX | Use a dedicated dense cosine index with 1,024 dimensions and external embeddings |
| AURA_URI, AURA_USER, AURA_PASSWORD | Optional dedicated Neo4j Aura instance. Leave blank to keep using the local graph |
| LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL | Optional project keys and regional URL. Set LANGFUSE_TRACING=true to send traces |

The standard Aura download fields NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD
and NEO4J_DATABASE also work. Use only one set of Aura fields. The launcher
keeps these separate from the local database password.

~~~powershell
.\workbench.ps1 build
.\workbench.ps1 check -Cloud
.\workbench.ps1 graph-check -Cloud
.\workbench.ps1 doctor -Cloud
.\workbench.ps1 seed -Cloud
.\workbench.ps1 evaluate -Cloud
.\workbench.ps1 smoke -Cloud
.\workbench.ps1 start -Cloud
~~~

- **check** validates field presence and format offline. **graph-check** only reads a constant from Neo4j.
- **doctor** checks database and provider access and makes one small embedding request. It expects an existing index.
- **seed** writes the synthetic revision to the selected graph and Pinecone. It embeds 25 descriptions in a batch. If the index is missing, creation requires an explicit opt-in. Set PINECONE_CREATE_INDEX=true only for that seed and restore false afterwards. Creation uses AWS us-east-1 and may use paid resources. Skip the initial doctor if provisioning and run it after seeding.
- **evaluate** embeds the ten questions in one batch and queries Pinecone ten times. It saves reports/cloud-week2.json. The local equivalent saves reports/week2-local.json. Neither evaluation calls a chat model.
- **smoke -Cloud** sends one synthetic ownership question through the hosted workflow and verifies the owner, site and citations. If tracing is enabled it checks for the new trace in the Langfuse project.
- **start -Cloud** checks the seeded stores and serves the cloud profile. Only use synthetic inputs. Investigations can use credits. The direct lookup buttons skip model calls. Restart after changing keys or data. To return to the offline profile run `.\workbench.ps1 start`.

The Docker image contains no private file. Keep .env and cloud reports out of
Git, shared folders, screenshots and uploads. Use a dedicated demo database and
index. If using a local graph in cloud mode, run the local start command first.

## Tools and development

FastAPI exposes /investigate, /ownership/{address}, /path, /discrepancies,
 /changes/{block_id} and /health. Start the same workflow as a stdio MCP
server with `.\workbench.ps1 mcp`. It offers investigate, ip_ownership,
documented_path, allocation_discrepancies and block_changes. Add -Cloud
only when the client may transmit questions and evidence to hosted services.

The Docker build runs Cargo tests and compiles the Rust IP membership tool.
For standalone development, use Python 3.12 or 3.13, install `pip install -e .`
and run `uvicorn netrag.api:app`. This uses the memory profile with the
packaged fixture and Python IP membership. Run `python -m unittest discover -s tests`
for isolated tests. Optional Linux browser tests use tests/browser.Dockerfile
and a running local API, with a writable /out for two screenshots.

~~~powershell
$output = (New-Item -ItemType Directory -Path tmp/ui -Force).FullName
$api = docker compose --env-file .env.example ps -q api
docker build -f tests/browser.Dockerfile -t netledgerrag-browser-test .
docker run --rm --network "container:$api" --mount "type=bind,src=$output,dst=/out" netledgerrag-browser-test
~~~

## Project material

- [Architecture decisions and data flow](docs/DESIGN.md)
- [Delivery plan](docs/PLAN.md)
- [Week 2 comparison and demo outline](docs/WEEK2-REPORT.md)
- [Local retrieval results](reports/week2-local.json)
- [Hosted retrieval results](reports/week2-semantic.json)
