# Robot simulator

Simulated robots that speak VDA 5050 over MQTT, one for every place in `STARTS`. Docker Compose starts ten. They share a
process, but each has a connection and a last will of its own. A robot sends its state twice a second and stands still
until it gets an `order`. Then it drives from node to node and picks and drops on the way (3 seconds each).

It refuses an order with the error names of VDA 5050 when another order is active, the first node is more than 1 m
away, or an action is not `pick` or `drop`. The same order twice changes nothing. Not supported yet: order updates
and a horizon.

`cancelOrder` drops the rest of the order. A pick or drop that has begun is finished, and between two nodes the robot
drives on to the next one, because only there it can take a new order. Until it stands, the action is `RUNNING`. A load
that was already picked up stays on the robot.

```bash
docker compose --profile sim up -d --build robot-simulator   # start (from the repository root)
docker compose --profile sim kill robot-simulator            # crash: the broker sends the last wills
docker compose --profile sim stop robot-simulator            # orderly shutdown: OFFLINE
```

Tests run inside Docker, because the project does not rely on the system Python:

```bash
docker build --target test --build-context contracts=../../contracts/vda5050 .
```

| Variable | Default |
|---|---|
| `MQTT_HOST`, `MQTT_PORT` | `localhost`, `1883` |
| `MQTT_ROBOT_SECRET` | none: no login. Otherwise each robot logs in with its serial number and a password made from this |
| `MANUFACTURER` | `hannaru` |
| `SERIAL_NUMBER` | `HNR-001`, the first one; the others count up from it |
| `STARTS` | `6,4`; more places with spaces between them: `6,4 42.5,4` |
| `MAP_ID` | `SIM-A` |
| `SPEED` | `2` (m/s) |
