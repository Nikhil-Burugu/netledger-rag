# Demo catalog

Open **IPAM → Intelligence → Investigate**. Use the selector under the seven
shortcuts. Run **Inspect records** first. Use **Generate explanation** for
semantic retrieval and a cited answer, or **Combine evidence** in local mode.
Each question is independent. These expectations assume the seeded records
are still present. The selector intentionally omits grading labels.

| Scenario | Question | What to check |
|---|---|---|
| Camera owner | Who owns 172.24.10.45? | 172.24.10.0/24, Physical Security, Branch North |
| Surveillance | Which network supports surveillance cameras? | Compare an empty direct result with the retrieved CCTV block and VLAN 210 |
| Team inventory | Which subnets belong to Physical Security? | Follow Physical Security back to 172.24.10.0/24 |
| Change reason | Why was 172.24.10.0/24 created? | CHG-10452 records the office expansion |
| Voice | Which voice networks exist across branch offices? | Branch North 172.24.1.0/24 and Branch South 172.24.3.0/24 |
| Longest prefix | Which allocation contains 172.16.4.20? | 172.16.4.0/24 wins over the enclosing /20 |
| South to billing | Why can't 172.24.2.67 reach 10.80.6.20 over HTTPS? | BS-RTR-01 and AZ-FW-01 on the documented path to 10.80.6.0/24 |
| Past incident | Have we previously experienced connectivity issues with billing? | INC-7014 concerns a prior billing issue. Current cause unknown |
| Unplanned range | Which observed Azure allocations are missing from IPAM? | 10.80.7.0/24 lacks an exact plan in the seeded inventory |
| Recovery history | What changed recently in the disaster recovery environment? | CHG-10455 and 172.17.5.0/24 |
| Maintenance | Which systems could be affected by maintenance on AZ-GW-01? | Billing API depends on the documented path through AZ-GW-01 |
| Unknown IP | Who owns 192.0.2.50? | No allocation, no generated owner |
| Retired subnet | What was 10.91.12.0/24 previously used for and why was it removed? | Historical rehearsal range retired under CHG-10004 |
| IPv6 | Which allocation contains 2001:db8:100::25? | 2001:db8:100::/48 at Headquarters |
| Office expansion | Which networks were introduced during the office expansion? | CHG-10452 and the camera allocation |
| Storage | Which site contains 172.16.18.35? | DC East, 172.16.18.0/24 |
| Azure database | Who owns 10.80.8.15? | Database Engineering, 10.80.8.0/24 |
| Azure West | Who owns 10.90.10.50? | Cloud Network Ops, 10.90.10.0/24 |
| Network lab | Which site contains 192.168.10.100? | Headquarters, 192.168.10.0/24 |
| Printer | Which subnet contains 172.20.5.51? | 172.20.5.0/24 |
| Voice incident | Which previous incident affected voice registration? | INC-7015 covers registration during a voice VLAN migration |

The seven shortcuts cover the North HTTPS failure, firewall guidance, ownership,
drift, change history, a documented path and runbooks. Use the
[live edit exercise](demo-scenarios/live-edit.md) to show synchronization.
The [course script](course-submission/demo-script.md) fits a short recording.
