# State

Updated: 2026-12-30. Stage: **1a, control core** (live map, login and missions finished, exit criteria not met yet).

## What works

- One simulated robot (Python) -> MQTT (VDA 5050 3.0.1) -> NestJS -> PostgreSQL -> Socket.IO -> live map in the browser.
- Every message is checked against the official schema. Invalid, duplicate, late and foreign messages are ignored.
- A crashed robot is shown as "connection lost" through its MQTT last will.
- After a server restart the browser connects again by itself and loads the current state.
- One Socket.IO room per site: a browser gets only the robots of the site it opened.
- Login with a 12-hour cookie. Everything in the API is closed by default, over GraphQL and Socket.IO.
- Roles OPERATOR, SITE_MANAGER and ADMIN. An admin sees every site, the others only the sites they belong to.
- Role, status and site membership are read from the database on every request and join, not from the cookie.
- Missions between two stacks of a site: create, assign to an online robot, cancel. Every change shows live.
- One mission never gets two robots and one robot never gets two missions, also when requests arrive at the same moment.
  The database guarantees it, see decision 10.
- Operators create and assign. Only site managers and admins cancel.
- UI in Korean and English, on desktop and phone, with a choice of site.

## Last test results (2026-12-30)

| Check | Result |
|---|---|
| Simulator, pytest | 5 passed |
| Backend, end-to-end with real PostgreSQL, Mosquitto and simulator container | 19 passed |
| Frontend, vitest | 4 passed |
| Type check, lint, build of both apps | clean |
| By hand in the browser | login, wrong password, logout, two sites, member blocked during an API restart, English |
| By hand, missions | create, assign, cancel, two windows live, operator refused, phone width |
| Both guards removed on purpose | the simultaneous-request tests fail, as they should |
| Built API (`node dist/...`) | starts |

## Known limits

- MQTT has no users or topic permissions yet, so PostgreSQL, MQTT and the API still listen on 127.0.0.1 only.
- Members come from the seed script. There is no screen to add, block or move them.
- Someone who loses a site keeps receiving its live data until the connection closes. Whatever changes members later
  must also close their connections.
- Logging out removes the cookie from the browser; a stolen copy stays valid until it expires or the member is blocked.
- No limit on login attempts.
- ASSIGNED only means that a robot is chosen in the database. Nothing is sent to the robot yet: it patrols on its own.
- A mission stays assigned when its robot goes offline. Somebody has to cancel it until timeouts exist.
- Only open missions can be read. There is no history and no record of who did what yet.
- The look of the UI is provisional. The owner will choose from several designs later.
- No automated browser test and no CI yet.
- Only one robot has been tried, not ten.

## Next task

Orders over VDA 5050: send the assigned mission to the robot, and let the simulator accept and drive it. A mission counts
as accepted only when the robot's own `state` reports the order.
