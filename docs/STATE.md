# State

Updated: 2026-12-30. Stage: **1a, control core** (live map, login, missions, orders and cancellation finished,
exit criteria not met yet).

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
- Assigning sends the robot a VDA 5050 order: the shortest way over the roads of the site to the pickup and then to the
  dropoff. The simulated robot drives it, picks up, drops and reports.
- After that only the robot's own `state` moves the mission on: ASSIGNED (sent) -> ACCEPTED -> COMPLETED, or FAILED with
  the reason. See decision 11.
- When the order cannot be sent, the mission stays PENDING and the robot stays free.
- Cancelling a mission that a robot has sends it `cancelOrder`. The mission is CANCELLING, and the robot busy, until the
  robot reports that it stopped. The request can be repeated. See decision 12.
- Operators create and assign. Only site managers and admins cancel.
- UI in Korean and English, on desktop and phone, with a choice of site.

## Last test results (2026-12-30)

| Check | Result |
|---|---|
| Simulator, pytest | 14 passed |
| Backend, end-to-end with real PostgreSQL, Mosquitto and simulator container | 34 passed |
| Frontend, vitest | 4 passed |
| Type check, lint, build of both apps | clean |
| By hand in the browser | login, wrong password, logout, two sites, member blocked during an API restart, English |
| By hand, missions | create, assign, cancel, two windows live, operator refused, phone width |
| By hand, orders | a robot carries a load from B3 to A2; a restart during a mission shows the failure |
| By hand, cancellation | the robot stops at the next node; connection lost while cancelling, then asked again |
| Both guards removed on purpose | the simultaneous-request tests fail, as they should |
| Built API (`node dist/...`) | starts |

## Known limits

- MQTT has no users or topic permissions yet, so PostgreSQL, MQTT and the API still listen on 127.0.0.1 only.
- Members come from the seed script. There is no screen to add, block or move them.
- Someone who loses a site keeps receiving its live data until the connection closes. Whatever changes members later
  must also close their connections.
- Logging out removes the cookie from the browser; a stolen copy stays valid until it expires or the member is blocked.
- No limit on login attempts.
- Without an answer from the robot a mission stays ASSIGNED, and when an accepted robot disappears it stays ACCEPTED.
  There is no timeout yet. A robot that is not online cannot be asked to cancel either.
- A robot that restarts while it is cancelling forgets the request. The mission stays CANCELLING until someone asks again.
- A load that was already picked up stays on the robot after a cancellation. Nobody is told to unload it yet.
- `instantActionStates` of a robot grow until it restarts, because `clearInstantActions` is not sent.
- An order is sent once. If that message is lost, it is not sent again.
- The robot gets the whole way at once. Nothing keeps two robots out of the same road yet.
- A robot gets an order only when it stands within 1 m of a node of the site's roads. The simulated robot always stops at
  a node. A real one that stops between two nodes after a cancellation could not be sent on.
- Ended missions show only while the page is open. There is no history and no record of who did what yet.
- The look of the UI is provisional. The owner will choose from several designs later.
- No automated browser test and no CI yet.
- Only one robot has been tried, not ten.

## Next task

Timeout and alarms. A robot that does not accept an order in time, or disappears during a mission, must raise an alarm
that an operator confirms, and the mission must not stay open for ever.
