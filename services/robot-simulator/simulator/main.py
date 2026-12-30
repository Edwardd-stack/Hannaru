"""Connects simulated robots to the MQTT broker and lets them carry out orders."""

import hashlib
import json
import logging
import os
import queue
import signal
import threading

import paho.mqtt.client as mqtt

from .robot import Robot, fleet

PERIOD = 0.5  # seconds between two state messages

log = logging.getLogger("simulator")


def password_of(serial_number: str, secret: str) -> str:
    """A password of its own for every robot. The broker makes the same one, see start-mosquitto.sh."""
    return hashlib.sha256(f"{serial_number}:{secret}".encode()).hexdigest()


def run(robot: Robot, stop: threading.Event) -> None:
    """One robot with a connection of its own, so that the broker notices when it alone is lost."""
    # The network thread only puts messages here. The loop below is the only one that changes the robot. One queue
    # for both topics, so that a cancellation never overtakes its order.
    commands: queue.SimpleQueue[tuple[str, bytes]] = queue.SimpleQueue()
    receive = {
        robot.topic("order"): robot.receive_order,
        robot.topic("instantActions"): robot.receive_instant_actions,
    }
    connection_topic = robot.topic("connection")

    client = mqtt.Client(
        mqtt.CallbackAPIVersion.VERSION2,
        client_id=f"{robot.manufacturer}-{robot.serial_number}",
    )
    # The broker for development has no accounts.
    if secret := os.environ.get("MQTT_ROBOT_SECRET"):
        client.username_pw_set(robot.serial_number, password_of(robot.serial_number, secret))
    # If the robot disappears without a word, the broker publishes this message for it.
    client.will_set(connection_topic, json.dumps(robot.connection("CONNECTION_BROKEN")), qos=1, retain=True)

    def on_connect(_client, _userdata, _flags, reason_code, _properties) -> None:
        if reason_code.is_failure:
            log.error("broker refused the connection: %s", reason_code)
            return
        log.info("%s is online", robot.serial_number)
        client.publish(connection_topic, json.dumps(robot.connection("ONLINE")), qos=1, retain=True)
        client.subscribe([(topic, 0) for topic in receive])

    client.on_connect = on_connect
    client.on_message = lambda _client, _userdata, message: commands.put((message.topic, message.payload))
    client.on_disconnect = lambda *args: log.warning("disconnected: %s", args[3])
    client.connect_async(os.environ.get("MQTT_HOST", "localhost"), int(os.environ.get("MQTT_PORT", "1883")), keepalive=10)
    client.loop_start()

    while not stop.wait(PERIOD):
        while not commands.empty():
            topic, payload = commands.get()
            try:
                receive[topic](json.loads(payload))
            except ValueError:
                log.warning("ignored a message that is not JSON on %s", topic)
        robot.step(PERIOD)
        # Without a connection the message is dropped: an old position is worth nothing later.
        if client.is_connected():
            client.publish(robot.topic("state"), json.dumps(robot.state()), qos=0)

    if client.is_connected():
        client.publish(connection_topic, json.dumps(robot.connection("OFFLINE")), qos=1, retain=True).wait_for_publish(3)
    client.disconnect()
    client.loop_stop()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    robots = fleet(
        manufacturer=os.environ.get("MANUFACTURER", "hannaru"),
        first_serial=os.environ.get("SERIAL_NUMBER", "HNR-001"),
        map_id=os.environ.get("MAP_ID", "SIM-A"),
        starts=os.environ.get("STARTS", "6,4"),
        speed=float(os.environ.get("SPEED", "2")),
    )
    # An error in one robot ends them all, like a crash. Otherwise it would stay online without a word.
    threading.excepthook = lambda args: (log.critical("crashed", exc_info=args.exc_value), os._exit(1))
    stop = threading.Event()
    for name in (signal.SIGTERM, signal.SIGINT):
        signal.signal(name, lambda *_: stop.set())
    threads = [threading.Thread(target=run, args=(robot, stop)) for robot in robots]
    for thread in threads:
        thread.start()
        stop.wait(PERIOD / len(robots))  # real robots do not all report at the same moment
    for thread in threads:
        thread.join()


if __name__ == "__main__":
    main()
