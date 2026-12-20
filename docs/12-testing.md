# Verification guide

From the repository root run the following in order. Start rebuilds the images.
The default profile runs without hosted credentials.

~~~powershell
.\workbench.ps1 start
.\workbench.ps1 test
.\workbench.ps1 evaluate
~~~

The build runs Go and Rust tests and the React type check. Test runs 30 Python
cases including MCP over stdio, then the PostgreSQL recovery exercise and HTTP
checks. The lines reporting simulated timeouts during recovery are expected.
Only temporary session tables and fake providers participate in that exercise.

To repeat the real mutation cycle on a disposable Week 2 demo, run
`python tests/live_sync.py --week2-demo` on the host while the app is running.
The script requires exclusive use of the demo. It refuses an occupied test
range, creates 10.95.241.0/24, transfers ownership, adds 10.95.240.0/23 and
checks the two records before removing the parent and its child. Audit history
remains. Interrupted runs can leave test blocks behind. Inspect them before
cleanup. Cloud mode also uses provider credits.

For cloud verification use `.\workbench.ps1 start -Cloud`, then
`.\workbench.ps1 evaluate -Cloud` and `.\workbench.ps1 smoke -Cloud`.
Evaluation embeds 20 questions and checks the negative case separately.
Smoke runs one cited answer and checks the exact generation trace if enabled.

## Browser test

~~~powershell
docker build -f tests/browser.Dockerfile -t netledgerrag-browser-test .
$output = (New-Item -ItemType Directory -Path tmp/ui -Force).FullName
$test = (Resolve-Path -LiteralPath tests/netledger-browser.mjs).Path
$service = docker compose --env-file .env.example -f compose.yaml -f compose.netledger.yaml ps -q netledger
docker run --rm --network "container:$service" --mount "type=bind,src=$output,dst=/out" --mount "type=bind,src=$test,dst=/check/netledger.mjs,readonly" netledgerrag-browser-test node netledger.mjs
~~~

For one live HTTPS generation add `-e LIVE_EXAMPLE=true` after `docker run`
with the cloud profile running. The [standalone test](../tests/browser.mjs)
runs with the same image's default command, the local API container network
and the output mount. Tests check rendered results, errors and mobile width.
