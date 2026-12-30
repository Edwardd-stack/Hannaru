#!/bin/sh
# Makes the accounts from the variables of the container, so that no password file has to be kept or copied.
set -eu
touch /tmp/passwords
chmod 600 /tmp/passwords
mosquitto_passwd -b /tmp/passwords api "$MQTT_API_PASSWORD"
for number in $(seq 1 10); do
	robot=$(printf 'HNR-%03d' "$number")
	# The simulator makes the same password, see simulator/main.py.
	password=$(printf '%s:%s' "$robot" "$MQTT_ROBOT_SECRET" | sha256sum | cut -d ' ' -f 1)
	mosquitto_passwd -b /tmp/passwords "$robot" "$password"
done
chown mosquitto /tmp/passwords
exec mosquitto -c /mosquitto/config/mosquitto.conf
