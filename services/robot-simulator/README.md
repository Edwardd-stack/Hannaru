# Robot simulator

One simulated robot that speaks VDA 5050 over MQTT. It sends its state twice a second and stands
still until it gets an `order`. Then it drives from node to node and picks and drops on the way (3 seconds each).

It refuses an order with the error names of VDA 5050 when another order is active, the first node is more than 1 m
away, or an action is not `pick` or `drop`. The same order twice changes nothing. Not supported yet: order updates,
a horizon, and `cancelOrder`.

```bash
docker compose --profile sim up -d --build robot-simulator   # start (from the repository root)
docker compose --profile sim kill robot-simulator            # crash: the broker sends the last will
docker compose --profile sim stop robot-simulator            # orderly shutdown: OFFLINE
```

Tests run inside Docker, because the project does not rely on the system Python:

```bash
docker build --target test --build-context contracts=../../contracts/vda5050 .
```

| Variable | Default |
|---|---|
| `MQTT_HOST`, `MQTT_PORT` | `localhost`, `1883` |
| `MANUFACTURER`, `SERIAL_NUMBER` | `hannaru`, `HNR-001` |
| `MAP_ID` | `SIM-A` |
| `SPEED` | `2` (m/s) |
