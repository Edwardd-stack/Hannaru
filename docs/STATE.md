# State

Updated: 2026-12-30. Stage: **1a, control core, finished** (live map, login, missions, orders, cancellation, alarms, audit log,
mission history, ten robots, the browser test, CI, the new look, the demo video). The public demo runs since 2026-12-30
at **https://hannaru.duckdns.org**: one AWS Lightsail server (Sydney, 2 GB, Ubuntu 24.04).
The same server also runs the Starbelly API since 2026-12-31, as its own compose project behind
this Caddy (see "Another project on the same server" in `docs/DEPLOY.md`).

## What works

- Ten simulated robots (Python) -> MQTT (VDA 5050 3.0.1) -> NestJS -> PostgreSQL -> Socket.IO -> live map in the browser.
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
  robot reports that it stopped. The request is repeated until the robot answers. See decision 12.
- A mission is failed when the robot does not accept the order within 10 seconds, or is silent for 60 seconds during the
  mission. Time in which the API itself could not listen does not count. See decision 13.
- Every failed mission raises an alarm on the screen of its site. It stays there until a member of the site acknowledges
  it; the database keeps who did and when.
- A robot that comes back still driving the order of a closed mission is asked to stop, without anybody doing anything.
- Operators create and assign. Only site managers and admins cancel.
- Every command of a logged-in member is recorded: who, when, what, and the result, also when it was refused. The record
  is written before the command runs. Site managers and admins read it on the page `/logs`. See decision 14.
- Every status a mission reaches is kept with its time. Members of a site find its ended missions on the page `/history`
  by result, robot and period, each with all its changes and the reason of a failure. See decision 15.
- UI in Korean and English, on desktop and phone, with a choice of site.
- The live map shows the site from a control tower, with robots as small vehicles. A robot has the same number and colour
  on the map and in the lists: blue drives, green charges, red has lost its connection. See decision 18.
- `npm --prefix frontend run demo:video` films `docs/images/demo.mp4` and its short loop for the README again after a change
  of the UI. Playwright plays the story of `frontend/demo/demo.spec.ts` with the built programs, a new database and the
  simulator, and ffmpeg joins the pictures. Nothing in the film is staged except the pause of the simulator, which it says.

- `docker-compose.prod.yml` runs everything on one server behind HTTPS, with accounts for the broker and one door to the
  outside. Visitors enter with one click as the demo site manager. See decision 19 and [DEPLOY.md](DEPLOY.md).
- Ten failed logins from one address close it out for 15 minutes. A member who is blocked or loses a site loses the live
  connection within 30 seconds. A site takes no more than 200 waiting missions.

## Last test results (2026-12-30)

| Check | Result |
|---|---|
| Simulator, pytest | 15 passed |
| Backend, end-to-end with real PostgreSQL, Mosquitto and simulator container | 54 passed |
| Frontend, vitest | 10 passed |
| Type check, lint, build of both apps | clean |
| By hand in the browser | login, wrong password, logout, two sites, member blocked during an API restart, English |
| By hand, missions | create, assign, cancel, two windows live, operator refused, phone width |
| By hand, orders | a robot carries a load from B3 to A2; a restart during a mission shows the failure |
| By hand, cancellation | the robot stops at the next node; connection lost while cancelling, then asked again |
| By hand, alarms | simulator frozen during a mission and before an order: both alarms, acknowledged; the robot stopped by itself after waking |
| By hand, command log | accepted and refused commands, empty site, English, phone width; older records and a refused reader with a faked answer |
| By hand, mission history | a mission cancelled on the way with its five changes, missions from before the history, filters, English, phone width; a second page with a faked answer |
| Browser, Playwright with the built API and web page | 2 passed, also with the new look |
| By hand, new look | four missions at once, an alarm, all robots lost, both sites, English, login, history and command log; widths 390, 820, 1360 and 1920 |
| CI on GitHub, commit 2e2eefb | all four jobs passed in about two minutes |
| By hand, ten robots | ten missions at the same time, all completed; all robots lost and back again; phone width |
| Load, see [LOAD.md](LOAD.md) | 10 robots: no report lost, 95 % reach a client within 7 ms; 125 robots still work, 150 are too many |
| Guards removed on purpose | the tests for simultaneous requests, silent robots, refused roles and pages of the history fail, as they should |
| Built API (`node dist/...`) | starts |
| Production setup on the developer's laptop (`https://localhost`) | `check.sh` and the browser visit passed; also a restart of the broker and the nightly reset with a visitor on the page |
| Public demo, `check.sh` on the server | all 12 checks passed |
| Public demo, from outside | certificate of Let's Encrypt valid, HTTP goes to HTTPS, the broker, database, API and web ports closed; the browser visit passed; desktop and phone |
| Web image built with 1.5 GB of memory and 2 GB of swap | works, 2.5 minutes on the laptop |

## Known limits

- The broker for development has no accounts, so its port is open on 127.0.0.1 only. Only the production setup has them.
- The public demo has no monitoring and no backup. New versions are put on the server by hand.
- The server is in Sydney, because the AWS account on the Free plan can only use that region. From Korea the first page
  needs about 2.5 seconds.
- The AWS Free plan ends six months after the sign-up (about 2027-06-30), or earlier when its credits are used up. The
  demo has to move or be paid for before that.
- Nothing limits how many requests or live connections one visitor of the demo opens.
- Members come from the seed script. There is no screen to add, block or move them.
- Logging out removes the cookie from the browser; a stolen copy stays valid until it expires or the member is blocked.
- The limit on failed logins is per address. Somebody with many addresses gets as many times ten attempts.
- A mission failed because of silence does not mean that the robot stopped. It may still be moving, and the alarm says so.
  Nothing on the platform can stop a robot that does not listen.
- The time limits are the same for every robot and are constants in the code. A mission that hangs while its robot keeps
  reporting is not noticed.
- Alarms show only on the page. There is no sound, message or escalation, and no list of acknowledged alarms.
- A load that was already picked up stays on the robot after a cancellation. Nobody is told to unload it yet.
- `instantActionStates` of a robot grow until it restarts, because `clearInstantActions` is not sent.
- An order is sent once. If that message is lost, it is not sent again: the mission fails after 10 seconds.
- The robot gets the whole way at once. Nothing keeps two robots out of the same road yet.
- A robot gets an order only when it stands within 1 m of a node of the site's roads. The simulated robot always stops at
  a node. A real one that stops between two nodes after a cancellation could not be sent on.
- The mission history does not say who gave a command; that is in the audit log. It is searched by the time of creation,
  not of the end, and does not update by itself while it is open.
- Of missions from before 2026-12-30 05:00 only the creation and the sending of the order are known. The page says so.
- The audit log has only the commands of members. Logins, and what the platform does by itself (failing a mission,
  stopping an unwanted order), are not in it. A request that GraphQL itself refuses, such as a missing field, is not either.
- A command about a site that does not exist is recorded without a site, so it can only be seen in the database.
- The database refuses to change or delete a finished record, but whoever owns the database can remove that protection.
- The audit log is never shortened, and it cannot be searched or exported yet.
- The ship, the cranes and the number of containers on the map are scenery. The platform does not know the stock of a yard.
- Robots are drawn larger than they are and always in front of the containers. Two robots at the same place cover each other.
- The browser test covers the main flow in Chrome and in Korean. Cancelling, alarms and the English page are not in it.
- GitHub does not play a video file of a repository, it only offers the download. A video uploaded in GitHub's editor plays.
- Robots drive through each other. Nothing reserves a road or avoids a collision, and the simulator does not notice one.
- The API handles one robot message at a time, so on the developer's laptop it keeps up with 125 robots and falls behind with 150.
- The ten simulated robots share a process, so a crash of the simulator takes all of them away at once.

## Next task

Stage 1b, see [ROADMAP.md](ROADMAP.md).
