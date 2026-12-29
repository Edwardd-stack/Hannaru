# State

Updated: 2026-12-30. Stage: **1a, control core** (first vertical slice finished, exit criteria not met yet).

## What works

- One simulated robot (Python) -> MQTT (VDA 5050 3.0.1) -> NestJS -> PostgreSQL -> Socket.IO -> live map in the browser.
- Every message is checked against the official schema. Invalid, duplicate, late and foreign messages are ignored.
- A crashed robot is shown as "connection lost" through its MQTT last will.
- After a server restart the browser connects again by itself and loads the current state.
- One Socket.IO room per site: a browser gets only the robots of the site it opened.
- UI in Korean and English, on desktop and phone.

## Last test results (2026-12-30)

| Check | Result |
|---|---|
| Simulator, pytest | 5 passed |
| Backend, end-to-end with real PostgreSQL, Mosquitto and simulator container | 5 passed |
| Frontend, vitest | 3 passed |
| Type check, lint, build of both apps | clean |
| By hand in the browser | robot moves, robot lost, API restart, English, phone width |

## Known limits

- **No login.** Anyone who reaches the API sees every site, so PostgreSQL, MQTT and the API listen on 127.0.0.1 only.
- MQTT has no users or topic permissions yet.
- The robot patrols on its own; it does not accept orders.
- The page opens the first site. There is no site selection.
- No automated browser test and no CI yet.
- Only one robot has been tried, not ten.

## Next task

Login and roles (OPERATOR, SITE_MANAGER, ADMIN), and site access checked in GraphQL and in `joinSite`.
