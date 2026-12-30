# Hannaru: project rules

Port and logistics robot control platform. Everything is simulated. Read `docs/STATE.md` first, then
`docs/ROADMAP.md`. The reasons behind the design are in `docs/DECISIONS.md`.

## Layout

- `backend/`: NestJS monorepo in the Nestar structure (`components`, `libs`, `schemas`, `socket`, `mqtt`, `database`).
- `frontend/`: Next.js Pages Router in the Nestar structure (`pages`, `apollo`, `libs`, `scss`, `public/locales`).
- `services/robot-simulator/`: Python, runs in Docker only (the system Python is 3.9).
- `infra/`: the broker for development, and everything that only the public demo on the server uses (`production/`).
- `contracts/vda5050/`: official schemas, version 3.0.1. Never edit them.

## Commands

| Where | Command |
|---|---|
| root | `docker compose up -d --wait`, `docker compose --profile sim up -d --build robot-simulator` |
| `backend/` | `npm run start:dev`, `npm run seed`, `npm run load -- [robots] [seconds]`, `npm run test:e2e`, `npm run typecheck`, `npm run lint`, `npm run build` |
| `frontend/` | `npm run dev`, `npm test`, `npm run test:browser`, `npm run demo:video` (needs ffmpeg), `npm run typecheck`, `npm run lint`, `npm run build` |
| server | `docker compose -f docker-compose.prod.yml --env-file .env.production ...`, `infra/production/reset-demo.sh` (empties the demo), `infra/production/check.sh`; see `docs/DEPLOY.md` |
| `services/robot-simulator/` | `docker build --target test --build-context contracts=../../contracts/vda5050 .` |

The backend tests need PostgreSQL, Mosquitto and the simulator image. They use their own databases `hannaru_test_*`.
`test:browser` needs Google Chrome and the ports 3000 and 3007, so stop the development servers first. It uses the
database `hannaru_browser` and removes the simulator container at the end. `.github/workflows/ci.yml` runs everything on
every push.

## Rules

- Speak Uzbek with the owner. Code, commits and `docs/` are in English, the README is in Korean, the UI in Korean and English.
- One task at a time, the smallest complete change. Tests for every business rule.
- Run tests, lint, type check and build before calling something done.
- The database changes only through migrations. A test compares them with the entities.
- Only the NestJS backend writes to the database.
- MQTT delivery is not proof of execution. Only the robot's reported state is.
- Emergency stop and collision safety never depend on this platform.
- Validate all external input. No secrets in Git.
- Write "simulation" wherever robots or sites are simulated. Never invent customers, metrics or experience.
- Git: work on `develop`, small conventional commits, then merge into `master`. The owner pushes.
- Plain setup steps get no commit and no Notion entry of their own; they go with the work they serve.
- Ask before anything that costs money, installs system-wide software or deletes files.
- At the end of a work session update `docs/STATE.md` and the Notion page "Hannaru Project".
