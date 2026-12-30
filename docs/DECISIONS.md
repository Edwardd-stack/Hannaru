# Decisions

Newest last. Do not reopen one without a new fact.

## 1. One repository (2026-12-29)

- **Context:** one developer; TypeScript, Python and shared message schemas change together.
- **Options:** separate backend and frontend repositories as in Nestar, or one repository.
- **Decision:** one repository.
- **Consequence:** one commit can change a message and everyone who uses it. The apps are still built and deployed
  separately. CI will need path filters.

## 2. Modular monolith, no microservices (2026-12-29)

- **Context:** one team, one database, low load. A mission must never go to two robots.
- **Options:** microservices, or one NestJS application with clear modules.
- **Decision:** one application. A separate process only for a real reason: another language (Python simulator),
  another load (vision, batch) or slow outside calls (LLM).
- **Consequence:** the dispatch rule is one database transaction. Only the backend writes to the database, so a
  module can still be moved out later.

## 3. MQTT with VDA 5050 3.0.1 (2026-12-29)

- **Context:** robots of different vendors must fit in.
- **Options:** own topics and messages, or the industry standard.
- **Decision:** VDA 5050, version pinned, official schemas in `contracts/`.
- **Consequence:** messages are larger than needed today, but a ROS 2 robot can replace a simulated one in Stage 5
  without a change in the backend.

## 4. PostgreSQL and TypeORM with migrations (2026-12-29)

- **Context:** sites, robots and missions are relational and need transactions. SQL was the most requested skill in
  the Busan postings that were studied.
- **Options:** MongoDB as in Nestar, or PostgreSQL.
- **Decision:** PostgreSQL only. `synchronize` is off.
- **Consequence:** every schema change is a reviewed migration. A test fails when migrations and entities differ.

## 5. GraphQL for our UI, Socket.IO for live data, REST later (2026-12-29)

- **Decision:** GraphQL (code-first) as in Nestar for reads and commands; Socket.IO with one room per site for live
  updates; REST with OpenAPI in Stage 2 for WMS/MES.
- **Consequence:** after every connection the browser joins its room first and then loads a snapshot, so nothing in
  between is lost.

## 6. Order of robot messages (2026-12-30)

- **Context:** messages can arrive twice or late. `headerId` starts again at 0 when a robot restarts.
- **Options:** compare `headerId`, or compare the robot's timestamp.
- **Decision:** a `state` is saved only if its timestamp is newer, checked inside one SQL `UPDATE`. A timestamp more
  than 60 seconds ahead is refused, because it would block all correct ones after it. `connection` messages are taken
  in arrival order: a last will carries the time of connecting, not of the loss.
- **Consequence:** a robot whose clock jumps back stays frozen until its clock catches up. Real robots need NTP.

## 7. A version number on every robot row (2026-12-30)

- **Context:** a live message can overtake the snapshot, and a lost connection does not change the state timestamp.
- **Decision:** the database counts every change; the browser keeps the copy with the higher number.
- **Consequence:** an old "online" can never replace a newer "connection lost".

## 8. Local only until there is a login (2026-12-30)

- **Decision:** PostgreSQL, MQTT and the API listen on 127.0.0.1.
- **Consequence:** the system cannot be opened from another device yet. That is intended.

## 9. Login with a JWT in an httpOnly cookie, member read from the database (2026-12-30)

- **Context:** GraphQL and Socket.IO need the same login. A blocked operator must be out at once.
- **Options:** JWT in the `Authorization` header with the token in localStorage as in Nestar; server-side sessions; JWT
  in a cookie.
- **Decision:** JWT (HS256, 12 hours) in a cookie with `httpOnly` and `SameSite=Strict`. The token only names the member.
  Role, status and sites come from the database each time. The guard is global: a query is closed unless it is marked
  `@Public()`. The WebSocket upgrade checks the `Origin` header itself, because CORS does not cover it.
- **Consequence:** page scripts cannot steal the token, and changed rights apply to the next request. The price is one
  small query per request. The web app and the API must run on the same site (for example `app.` and `api.` of one
  domain).

## 10. The database decides who gets a mission (2026-12-30)

- **Context:** two operators can press "assign" at the same moment, for the same mission or for the same robot.
- **Options:** read first and then write; lock rows with `SELECT ... FOR UPDATE`; a lock in Redis; conditions inside one
  `UPDATE` with a unique index.
- **Decision:** one `UPDATE` that changes the mission only while it is `PENDING` and the robot is online at that site.
  A partial unique index allows each robot one `ASSIGNED` mission. The loser gets a clear refusal code.
- **Consequence:** the rule holds with several API servers too, and needs no extra service. New busy statuses must be added
  to the index, or the rule would silently stop covering them.

## 11. Only the robot's own report moves a mission on (2026-12-30)

- **Context:** MQTT delivery says nothing about what a robot does. An order can be lost, refused, or forgotten in a
  restart. VDA 5050 has no answer message: the robot shows the order in its `state`, or an error that names the order.
- **Options:** count the mission as accepted once it is published; publish with QoS 1 and trust the broker's receipt; read
  every `state`.
- **Decision:** the mission id is the `orderId`. ASSIGNED means sent. ACCEPTED, COMPLETED and FAILED come only from a
  `state` that passed the check of decision 6. The order goes out with QoS 0, not retained, and never waits in a queue.
  It is sent inside the transaction that assigns the mission, so a failed send leaves the mission waiting.
- **Consequence:** a lost acceptance does no harm, because the next `state` says the same again. A robot never gets an old
  order after a broken connection. Decision 10 now covers ASSIGNED and ACCEPTED. If the commit itself fails after sending,
  the robot drives an order that the database does not know; that is rare and not handled yet.

## 12. A mission is cancelled when the robot has stopped, not when someone asks (2026-12-30)

- **Context:** a cancellation can get lost, or come too late. If the mission were closed at once, the robot could still
  be driving while the platform calls it free.
- **Options:** close the mission and hope; forbid cancelling after acceptance; an extra status until the robot confirms.
- **Decision:** the status CANCELLING. The mission ends as CANCELLED when the robot reports `cancelOrder` as FINISHED, or as
  FAILED while it has no such order. If the order was already done, the mission is COMPLETED. The action id is always
  the same, so asking twice is harmless. This replaces the earlier rule "cancel an unanswered order after 5 seconds",
  which only guessed that the robot did not have it.
- **Consequence:** CANCELLING counts as busy in decision 10. The first version refused the
  request when the robot was not online; decision 13 replaced that.

## 13. Silence fails a mission, but never proves that the robot stopped (2026-12-30)

- **Context:** a robot that does not answer sends nothing, so no message can move its mission on. The mission would stay
  open and the robot busy for ever. A robot that returns may still be driving the old order.
- **Options:** keep the mission open until a person closes it; a timer in memory per mission; a job queue in Redis; one
  check that runs every second over the database.
- **Decision:** every second one conditional `UPDATE` fails missions that were not accepted within 10 seconds, or whose
  robot has been silent for 60 seconds (VDA 5050 asks for a `state` at least every 30). Arrival times come from the clock
  of the database, not of the robot. The time counts only while the API is connected to the broker. The alarm is written
  in the same transaction as the failure. When a robot reports an order whose mission is closed, it gets `cancelOrder`
  until it answers. The same rule now repeats every cancellation, so cancelling is also possible while a robot is offline.
- **Consequence:** the check survives a restart and works with several API servers, because only one `UPDATE` can win.
  The text of the alarm says that the robot may still be moving. A late order may be driven for a moment before the
  robot is stopped at the next node.

## 14. A command is recorded before it runs (2026-12-30)

- **Context:** after an incident somebody asks who gave which command. A record written only after a success misses the
  refused commands, and the ones during which the server crashed.
- **Options:** a log line in every service method; triggers on the tables; one record after the command; one record
  before it that gets the result afterwards.
- **Decision:** an interceptor around every GraphQL mutation writes the record first and adds the result at the end. If the
  record cannot be written, the command does not run. Commands refused because of the role never reach the
  interceptor, so the guard records those. Only a fixed list of input fields is kept, so a password cannot get into the
  log. A trigger refuses to change or delete a finished record.
- **Consequence:** a new mutation is recorded without anybody thinking of it. A record without a result means that the end
  is unknown, and the page says so. "Accepted" means that the platform took the command, not that the robot carried
  it out (decision 11); the page shows the state of the mission next to it. Each command costs a few small queries more.

## 15. The database writes the history of a mission (2026-12-30)

- **Context:** seven different paths change the status of a mission: commands, reports of the robot, time limits. A
  history with a gap is worse than none, because nobody sees the gap.
- **Options:** write the change in every path; write it in the one method that they share; event sourcing, where the
  status is computed from the changes; a trigger on `missions`.
- **Decision:** a trigger writes a row to `mission_events` whenever a mission is created or its status changes. It
  belongs to the same transaction, so an order that could not be sent leaves no trace of an assignment. The time is
  `clock_timestamp()`, because `now()` is the start of a transaction that may have waited for the change before it.
  Missions from before the table got only the two times that were known.
- **Consequence:** code that is written later cannot forget the history. A part of the behaviour is in a migration and
  not in the TypeScript code, so the entity names the trigger. The list is ordered by the creation of the mission,
  which never changes, and pages continue after the last mission shown, so new missions do not shift them.

## 16. Ten robots in one process, and a load test with its own database (2026-12-30)

- **Context:** ten robots must run on one laptop, and the load must be measured without filling the demo site with
  missions. Records of the audit log cannot be deleted.
- **Options:** ten containers; one container with one thread and one MQTT connection per robot. Measuring with a ready
  tool such as k6; a script of our own.
- **Decision:** one container. Every robot keeps its own connection, because the broker sends the last will per
  connection. The script follows each report from the broker to the clients by the robot and the time in the report, which
  a tool that only sends HTTP requests cannot do. It uses the built API, a database of its own and the real simulator.
- **Consequence:** the measurement can be repeated with one command and shows lost reports, not only averages. All runs
  on one computer, so the figures are good for comparing versions, not for promising a capacity.

## 17. The browser test uses the built programs, the real simulator and the installed Chrome (2026-12-30)

- **Context:** the main flow must be checked in a real browser on every push, and also that the built API starts. The
  other tests load the API from its source.
- **Options:** a test against the development servers; a test with a faked API; one with the built API, the built page,
  PostgreSQL, Mosquitto and the simulator. Playwright's own browsers, or the Chrome that is already installed.
- **Decision:** the built programs and the real services, in one test that follows an operator from login to the history
  of a completed mission. Chrome is on the machines of GitHub and of the developer, so no browser is downloaded. A new
  database for every run keeps test missions out of the demo site. The simulated robots drive four times as fast.
- **Consequence:** one test covers every part at once, but it needs the ports of the development servers, and a failure does
  not name the part. The trace that CI keeps shows each step. Rules and edge cases stay in the faster backend tests.

## 18. The map as a view from a control tower, drawn in plain SVG (2026-12-30)

- **Context:** the first look, a flat sea chart, did not show at first sight that this is a port with robots. The owner
  compared six designs and chose the view from a control tower.
- **Options:** the flat map in other colours; a diagonal (isometric) view; a view from the front with perspective. Drawn
  with a 3D library, as a picture, or as SVG.
- **Decision:** the view from the front, because left and right stay as they are on the site and no road is hidden. A
  small function turns metres into pixels (`frontend/libs/tower.ts`), so every site is drawn from its own map data. SVG
  needs no new library, stays sharp and keeps texts readable for screen readers and tests. Phones get a steeper view with
  larger numbers. Scenery uses no strong blue, green or red, because these show the state of robots and alarms.
- **Consequence:** distances cannot be measured on the picture any more; the exact position is in the list of robots.
  The view cannot be turned or zoomed. Scenery makes it look like a port, so STATE.md says what of it is not data.

## 19. The public demo on one server with Docker Compose (2026-12-30)

- **Context:** employers should be able to try the platform before stage 2b. Robots, broker and API have to run all the
  time, and the login cookie works only when the page and the API share one site.
- **Options:** the page on Vercel, the database on Neon and the rest on a free service that sleeps; Kubernetes; one server.
- **Decision:** one small Linux server with Docker Compose. Caddy is the only container with open ports. It gets the
  certificate and sends `/graphql` and `/socket.io` to the API and everything else to the page. The broker of the demo has
  accounts: the API may only read reports and send commands, and a robot has only its own topics. Ten failed logins
  close an address out for 15 minutes; members are never locked, because then anybody could lock them. Every
  visitor uses the same site manager account, there is no administrator, and the data is emptied every night.
- **Consequence:** nothing sleeps and the parts are the same as in development. When the server is down, everything is. A
  new version takes the site away for some seconds. The limit on logins is in the memory of the one API. The Content
  Security Policy has to allow inline scripts, because Next.js starts its pages with one that changes with every build.
