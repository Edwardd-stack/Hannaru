#!/bin/sh
# Empties the database of the public demo and fills it with the demo sites. For the first start, and every night.
set -eu
cd "$(dirname "$0")/../.."
compose() {
	docker compose -f docker-compose.prod.yml --env-file .env.production "$@"
}
compose up -d --wait postgres mosquitto
compose stop api
compose exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
compose up -d --wait
compose exec -T api node scripts/seed.mjs
# The API ignored the robots while the table was empty, so they have to say again that they are online.
compose restart robot-simulator
