# Roadmap

A stage starts only when the previous one meets its exit criteria. Each ends with a demo, tests, a README section
and a short video.

| Stage | Content | Exit criterion |
|---|---|---|
| **1a** | Control core | See below |
| 1b | Incident reports, comments, favourites, recently viewed, alarm subscription, daily KPI batch | Tests for every rule |
| 2 | PLC simulator (Modbus TCP, OPC UA), mock WMS/MES over REST, Linux server, HTTPS, CI/CD | No data lost after a 10-minute outage; public demo |
| 3 | Damage detection with computer vision | Precision, recall and failure examples on a held-out set |
| 4 | AI diagnostics with RAG and pgvector | 50-question set, every answer cites a source, a person approves commands |
| 5 | ROS 2, Nav2, Gazebo | A mission from the web UI is completed in Gazebo |
| 6 | Physical AI: MuJoCo, LeRobot ACT | Success rate over 100 trials with failures analysed |

Optional: a C# / ASP.NET Core WMS adapter.

## Stage 1a tasks, in order

| # | Task | Done when |
|---|---|---|
| 1 | ~~First slice: one robot live on the map~~ | Done 2026-12-30 |
| 2 | ~~Login, roles, site membership~~ | Done 2026-12-30: an operator cannot see another site, over GraphQL or Socket.IO |
| 3 | ~~Missions and dispatch~~ | Done 2026-12-30: two simultaneous requests never give one mission to two robots, or one robot two missions |
| 4 | Orders over VDA 5050, robot side in the simulator | A mission counts as accepted only when the robot's `state` reports the order |
| 5 | Timeout and alarms | No acceptance in time: the mission is failed and an alarm is raised |
| 6 | Audit log | Every command has issuer, time and result |
| 7 | Ten robots | Ten simulated robots live on the map; load measured |
| 8 | Browser test and CI | The main flow runs in Playwright on every push, and the built API starts |
| 9 | New look | Several designs to compare, the owner chooses one; no logic changes |

Before any public deployment: MQTT accounts with per-robot topic permissions, TLS, a limit on login attempts,
a screen to manage members.
