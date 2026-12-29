# State

Updated: 2026-12-30. Stage: **1a, control core** (live map and login finished, exit criteria not met yet).

## What works

- One simulated robot (Python) -> MQTT (VDA 5050 3.0.1) -> NestJS -> PostgreSQL -> Socket.IO -> live map in the browser.
- Every message is checked against the official schema. Invalid, duplicate, late and foreign messages are ignored.
- A crashed robot is shown as "connection lost" through its MQTT last will.
- After a server restart the browser connects again by itself and loads the current state.
- One Socket.IO room per site: a browser gets only the robots of the site it opened.
- Login with a 12-hour cookie. Everything in the API is closed by default, over GraphQL and Socket.IO.
- Roles OPERATOR, SITE_MANAGER and ADMIN. An admin sees every site, the others only the sites they belong to.
- Role, status and site membership are read from the database on every request and join, not from the cookie.
- UI in Korean and English, on desktop and phone, with a choice of site.

## Last test results (2026-12-30)

| Check | Result |
|---|---|
| Simulator, pytest | 5 passed |
| Backend, end-to-end with real PostgreSQL, Mosquitto and simulator container | 12 passed |
| Frontend, vitest | 3 passed |
| Type check, lint, build of both apps | clean |
| By hand in the browser | login, wrong password, logout, two sites, member blocked during an API restart, English |
| Built API (`node dist/...`) | starts |

## Known limits

- MQTT has no users or topic permissions yet, so PostgreSQL, MQTT and the API still listen on 127.0.0.1 only.
- Members come from the seed script. There is no screen to add, block or move them.
- OPERATOR and SITE_MANAGER may do the same today. The difference starts with missions.
- Someone who loses a site keeps receiving its live data until the connection closes. Whatever changes members later
  must also close their connections.
- Logging out removes the cookie from the browser; a stolen copy stays valid until it expires or the member is blocked.
- No limit on login attempts.
- The robot patrols on its own; it does not accept orders.
- The look of the UI is provisional. The owner will choose from several designs later.
- No automated browser test and no CI yet.
- Only one robot has been tried, not ten.

## Next task

Missions and dispatch: two simultaneous requests must never give one mission to two robots, or one robot two missions.
