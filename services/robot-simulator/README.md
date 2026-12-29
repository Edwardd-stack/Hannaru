# Robot simulator

One simulated robot that speaks VDA 5050 over MQTT. It patrols the demo yard and sends its state
twice a second. It does not accept orders yet.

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
