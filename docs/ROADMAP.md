# Roadmap

A stage starts only when the previous one meets its exit criteria. Each ends with a demo, tests, a README section
and a short video.

| Stage | Content | Exit criterion |
|---|---|---|
| **1a** | Control core | See below |
| 1b | Incident reports, comments, favourites, recently viewed, alarm subscription, daily KPI batch, screen to manage members | Tests for every rule |
| 1c | Several robots: automatic dispatch, road reservation, deadlock handling, detours, automatic charging | Ten robots for one hour: never two on one road section, deadlocks solved without a person |
| 2 | PLC simulator (Modbus TCP, OPC UA), mock WMS/MES over REST, a Java (Spring Boot) adapter | No data lost after a 10-minute outage |
| 2b | Linux server with HTTPS, automatic deployment, monitoring, Kafka, Kubernetes | Public demo; load measured with 100 robots |
| 3 | Damage detection with computer vision | Precision, recall and failure examples on a held-out set |
| 4 | AI diagnostics with RAG and pgvector | 50-question set, every answer cites a source, a person approves commands |
| 5 | ROS 2, Nav2, Gazebo, a bridge in Python (rclpy) | A mission from the web UI is completed in Gazebo |
| 6 | Physical AI: MuJoCo, LeRobot ACT | Success rate over 100 trials with failures analysed |

Notion holds the same plan as 70 numbered tasks.

## Stage 1a tasks, in order

| # | Task | Done when |
|---|---|---|
| 1 | ~~First slice: one robot live on the map~~ | Done 2026-12-30 |
| 2 | ~~Login, roles, site membership~~ | Done 2026-12-30: an operator cannot see another site, over GraphQL or Socket.IO |
| 3 | ~~Missions and dispatch~~ | Done 2026-12-30: two simultaneous requests never give one mission to two robots, or one robot two missions |
| 4 | ~~Orders over VDA 5050, robot side in the simulator~~ | Done 2026-12-30: a mission counts as accepted only when the robot's `state` reports the order |
| 5 | ~~Cancel a running mission (`cancelOrder`)~~ | Done 2026-12-30: the mission is cancelled only when the robot reports that it stopped |
| 6 | ~~Timeout and alarms~~ | Done 2026-12-30: no acceptance in time, or a silent robot: the mission is failed and an alarm is raised |
| 7 | ~~Audit log~~ | Done 2026-12-30: every command of a member has issuer, time and result, also when it was refused |
| 8 | ~~Mission history~~ | Done 2026-12-30: ended missions are found by result, robot and period, each with all its changes |
| 9 | ~~Ten robots~~ | Done 2026-12-30: ten simulated robots live on the map; load measured, see [LOAD.md](LOAD.md) |
| 10 | ~~Browser test and CI~~ | Done 2026-12-30: the main flow runs in Playwright on every push, and the built API starts |
| 11 | ~~New look~~ | Done 2026-12-30: the owner chose the view from a control tower out of six designs; no logic changes |
| 12 | ~~Demo video and README~~ | Done 2026-12-30: login to completed mission in 46 seconds of the video, with robots at three times their normal speed |

What a public deployment needed is done: MQTT accounts with per-robot topic permissions, TLS, a limit on login attempts,
and closing the live connections of members who are blocked or moved. The demo runs at https://hannaru.duckdns.org since
2026-12-30, see [DEPLOY.md](DEPLOY.md). Stage 2b adds the rest:
automatic deployment, monitoring and more than one server.
