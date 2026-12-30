# Deployment

The public demo runs on one Linux server with Docker Compose. Only Caddy (ports 80 and 443) can be reached from outside.

```
visitor -- HTTPS --> Caddy --+--> web (Next.js)
                             +--> api (NestJS) --> postgres
                                      |
                                  mosquitto <-- robot-simulator
```

It needs about 300 MB of memory while running. Building the images needs more, so the server should have 2 GB of memory
and swap.

## First start

1. A server with Ubuntu 24.04, 2 GB of memory, a fixed IPv4 address and no IPv6. Open only the ports 22, 80 and 443.
2. A name whose DNS A record points to the address. Caddy gets the certificate for it, so this comes before the start.
3. On the server:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"   # then log out and in again
git clone https://github.com/bek-engineer/Hannaru.git && cd Hannaru
cp .env.production.example .env.production && chmod 600 .env.production
while grep -q '=replace-me' .env.production; do
  sed -i "0,/=replace-me/s//=$(openssl rand -hex 32)/" .env.production
done
nano .env.production              # set SITE_ADDRESS
docker compose -f docker-compose.prod.yml --env-file .env.production build
infra/production/reset-demo.sh
infra/production/check.sh
```

4. The demo is emptied every night at 04:00 in Korea. With `crontab -e`, on a server whose clock is UTC:

```
0 19 * * * $HOME/Hannaru/infra/production/reset-demo.sh > $HOME/reset-demo.log 2>&1
```

## New version

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build --wait
```

Migrations run when the API starts. The site is away for a few seconds.

## Another project on the same server

Caddy also serves the sites in `infra/production/sites/`. Their files stay out of Git, because they belong to the server.

1. The other project runs with its own Compose file, opens no ports and joins the external network `hannaru-edge`.
   Its service name must be unique, because Caddy finds it by that name.
2. Its DNS A record points to this server. Its Caddy file goes to `infra/production/sites/<name>.caddy`.
3. Caddy reads it without a break for the visitors:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec caddy caddy reload --config /etc/caddy/Caddyfile
```

A broken file in `sites/` is refused by the reload, but it would stop Caddy at the next restart. Remove it then.

## Good to know

- `reset-demo.sh` deletes all missions, alarms and logs. That is right only for a demo.
- `SITE_ADDRESS` and `DEMO_PASSWORD` are written into the web page, so a change needs a new build.
- A changed `POSTGRES_PASSWORD` does not change the password in a database that already exists.
- There is no IPv6, because Docker would then show all IPv6 visitors as one address to the limit on failed logins.
- `check.sh` ends by using up the failed logins of the computer that runs it, for 15 minutes.
- Logs: `docker compose -f docker-compose.prod.yml --env-file .env.production logs --tail 100 api`
