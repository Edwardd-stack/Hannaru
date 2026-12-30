#!/bin/bash
# Checks a running docker-compose.prod.yml from outside, as a visitor and as a robot that breaks the rules.
# It uses up the failed logins of this computer, so the last step needs 15 minutes or a restart of the API to run again.
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; . ./.env.production; set +a
compose() { docker compose -f docker-compose.prod.yml --env-file .env.production "$@"; }
site=https://$SITE_ADDRESS
jar=$(mktemp)
trap 'rm -f "$jar"' EXIT
# Only on localhost Caddy signs the certificate itself.
insecure=(); [ "$SITE_ADDRESS" = localhost ] && insecure=(-k)
request() { curl -sS --max-time 10 ${insecure[@]+"${insecure[@]}"} "$@"; }
graphql() { request -b "$jar" -c "$jar" -H 'content-type: application/json' "$site/graphql" -d "$1" "${@:2}"; }
login() { graphql "{\"query\":\"mutation { login(input: { loginId: \\\"$1\\\", memberPassword: \\\"$2\\\" }) { memberRole } }\"}" "${@:3}"; }
expect() { # name, pattern, text
	if grep -qE "$2" <<<"$3"; then echo "ok    $1"; else echo "FAIL  $1: $3"; exit 1; fi
}

expect 'HTTP goes to HTTPS' '^308 https://' "$(request -o /dev/null -w '%{http_code} %{redirect_url}' "http://$SITE_ADDRESS/login")"
expect 'the page opens' '^200$' "$(request -o /dev/null -w '%{http_code}' "$site/login")"
expect 'security headers' 'frame-ancestors' "$(request -I "$site/login" | grep -i content-security-policy)"
expect 'only Caddy has open ports' '^caddy$' "$(compose ps --format '{{.Service}} {{.Ports}}' | grep -- '->' | cut -d ' ' -f 1 | tr '\n' ' ' | sed 's/ $//')"

expect 'closed without a login' UNAUTHENTICATED "$(graphql '{"query":"{ getSites { id } }"}')"
expect 'no administrator with the public password' UNAUTHENTICATED "$(login admin "$DEMO_PASSWORD")"
expect 'the demo account' SITE_MANAGER "$(login manager "$DEMO_PASSWORD")"
expect 'the cookie travels only over HTTPS' '#HttpOnly_[^	]*	FALSE	/	TRUE	' "$(cat "$jar")"
id=$(graphql '{"query":"{ getSites { id siteCode } }"}' | grep -oE '"id":"[^"]+","siteCode":"SIM-A"' | cut -d '"' -f 4)
online=0
for _ in $(seq 20); do
	online=$(graphql "{\"query\":\"{ getRobots(input: { siteId: \\\"$id\\\" }) { connection } }\"}" | grep -o ONLINE | wc -l | tr -d ' ')
	[ "$online" = 10 ] && break
	sleep 1
done
expect 'ten robots are online' '^10$' "$online"

broker() { compose exec -T mosquitto sh -c "$1" 2>&1 || true; }
expect 'no robot without an account' 'not authori[sz]ed' "$(broker 'mosquitto_pub -t vda5050/v3/hannaru/HNR-001/state -m x')"
expect 'a robot cannot speak for another one' '^own $' "$(broker '
	password=$(printf "HNR-001:%s" "$MQTT_ROBOT_SECRET" | sha256sum | cut -d " " -f 1)
	(mosquitto_sub -u api -P "$MQTT_API_PASSWORD" -t vda5050/v3/+/+/connection -R -W 3 2>/dev/null &
	sleep 1
	for robot in HNR-002 HNR-001; do
		[ $robot = HNR-001 ] && text=own || text=foreign
		mosquitto_pub -u HNR-001 -P "$password" -q 1 -t vda5050/v3/hannaru/$robot/connection -m $text
	done
	wait) | tr "\n" " "')"

# A visitor who writes the header of a proxy must not get new attempts.
for i in $(seq 9); do login manager wrong -H "X-Forwarded-For: 10.0.0.$i" >/dev/null; done
expect 'guessing passwords is stopped' TOO_MANY_ATTEMPTS "$(login manager wrong -H 'X-Forwarded-For: 10.0.1.1')"
echo 'All checks passed.'
