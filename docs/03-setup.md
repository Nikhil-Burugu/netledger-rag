# Run the demo

Use Docker Desktop with Linux containers and PowerShell. Open the repository root.
The first build downloads Go, npm, Python, Rust and container dependencies.
Ports 8081, 8000, 7474 and 7687 must be free on loopback. The IPAM database
has no host port.

~~~powershell
.\workbench.ps1 start
.\workbench.ps1 test
.\workbench.ps1 evaluate
~~~

Open [the native tab](http://127.0.0.1:8081/ipam/intelligence). A fresh seed
creates nine commits covering 34 blocks, including six added for these scenarios.
Wait for Synchronized. Check the two block counts match. Running start again
keeps existing records. Stop with `.\workbench.ps1 stop`.

For cloud mode follow [the credentials guide](../README.md#connect-cloud-services).
The same IPAM volume feeds both profiles. Run one worker profile at a time.
Always run start before switching to that profile's assessment or MCP client.
Only use synthetic data. In cloud mode a committed edit can leave this machine
during indexing even when nobody asks a question.
