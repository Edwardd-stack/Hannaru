// Measures the built API with many simulated robots that work without a break: npm run load -- [robots] [seconds] [browsers]
// It uses a database and a port of its own, and removes everything at the end. The broker is shared, so stop the
// development API and simulator first; otherwise they take a part of the load.
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { hash } from 'bcryptjs';
import mqtt from 'mqtt';
import pg from 'pg';
import { io } from 'socket.io-client';

process.loadEnvFile('../.env');
const [ROBOTS = 10, SECONDS = 60, BROWSERS = 3] = process.argv.slice(2).map(Number);
const DATABASE = 'hannaru_load';
const PORT = 3999;
const API = `http://127.0.0.1:${PORT}`;
const MANUFACTURER = `load-${randomUUID().slice(0, 8)}`;
const CONTAINER = `hannaru-${MANUFACTURER}`;
const WARM_UP = 10; // seconds
const STATIONS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3'];

const run = promisify(execFile);
const serials = Array.from({ length: ROBOTS }, (_, i) => `L-${String(i + 1).padStart(3, '0')}`);
const connectTo = async (database) => {
	const { POSTGRES_HOST: host, POSTGRES_PORT, POSTGRES_USER: user, POSTGRES_PASSWORD: password } = process.env;
	const client = new pg.Client({ host, port: Number(POSTGRES_PORT), user, password, database });
	await client.connect();
	return client;
};
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
const inMs = (values) => {
	const sorted = values.toSorted((a, b) => a - b);
	return [0.5, 0.95, 0.99, 1].map((q) => quantile(sorted, q)?.toFixed(1)).join(' / ');
};

const cleanUp = [];
let cookie = '';
const graphql = async (query, input) => {
	const response = await fetch(`${API}/graphql`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', cookie },
		body: JSON.stringify({ query, variables: { input } }),
	});
	const { data, errors } = await response.json();
	if (errors) throw new Error(errors[0].message);
	return { data, setCookie: response.headers.get('set-cookie') };
};

/** Seconds of processor time that the API has used so far. ps prints [hours:]minutes:seconds. */
const usageOf = async (pid) => {
	const { stdout } = await run('ps', ['-o', 'time=,rss=', '-p', String(pid)]);
	const [time, rss] = stdout.trim().split(/\s+/);
	return { cpu: time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0), megabytes: Number(rss) / 1024 };
};

const measure = async () => {
	const admin = await connectTo('postgres');
	cleanUp.push(async () => {
		await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
		await admin.end();
	});
	await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
	await admin.query(`CREATE DATABASE ${DATABASE}`);

	const api = spawn('node', ['dist/apps/hannaru-api/main'], {
		env: { ...process.env, POSTGRES_DB: DATABASE, API_PORT: String(PORT) },
		stdio: ['ignore', 'ignore', 'inherit'],
	});
	cleanUp.push(async () => {
		if (api.exitCode === null && api.kill()) await new Promise((resolve) => api.once('exit', resolve));
	});
	for (let tries = 0; !(await fetch(`${API}/graphql`).catch(() => null)); tries++) {
		if (tries > 100 || api.exitCode !== null) throw new Error('The API did not start');
		await sleep(200);
	}

	const db = await connectTo(DATABASE);
	cleanUp.push(() => db.end());
	await db.query(readFileSync('apps/hannaru-api/src/database/seed.sql', 'utf8'));
	const [{ id: siteId, roadMap }] = (await db.query(`SELECT "id", "roadMap" FROM "sites" WHERE "siteCode" = 'SIM-A'`))
		.rows;
	const { rows: robots } = await db.query(
		`INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "version")
		 SELECT $1, serial, $2, serial, 1 FROM unnest($3::text[]) AS serial RETURNING "id"`,
		[siteId, MANUFACTURER, serials],
	);
	const password = randomUUID();
	await db.query(
		`INSERT INTO "members" ("loginId", "memberPassword", "memberName", "memberRole") VALUES ('load', $1, 'load', 'ADMIN')`,
		[await hash(password, 10)],
	);
	const login = `mutation ($input: LoginInput!) { login(input: $input) { id } }`;
	cookie = (await graphql(login, { loginId: 'load', memberPassword: password })).setCookie.split(';')[0];

	/** What the robots sent, and when each browser got it. A robot and the time of its report name one message. */
	const sent = new Map();
	const received = Array.from({ length: BROWSERS }, () => new Map());
	const nameOf = (serial, time) => `${serial} ${new Date(time).getTime()}`;

	const broker = await mqtt.connectAsync(process.env.MQTT_URL);
	cleanUp.push(async () => {
		// The broker keeps the last connection message of every robot until it gets an empty one.
		for (const serial of serials) {
			await broker.publishAsync(`vda5050/v3/${MANUFACTURER}/${serial}/connection`, '', { retain: true, qos: 1 });
		}
		await broker.endAsync();
	});
	broker.on('message', (_topic, payload) => {
		const { serialNumber, timestamp } = JSON.parse(payload.toString());
		sent.set(nameOf(serialNumber, timestamp), performance.now());
	});
	await broker.subscribeAsync(`vda5050/v3/${MANUFACTURER}/+/state`);

	const online = new Set();
	const answers = [];
	const ended = { COMPLETED: 0, FAILED: 0, CANCELLED: 0 };
	let isWorking = true;
	const failures = [];
	const giveMission = async (robotId) => {
		const pickup = STATIONS[Math.floor(Math.random() * STATIONS.length)];
		const others = STATIONS.filter((station) => station !== pickup);
		const dropoff = others[Math.floor(Math.random() * others.length)];
		const start = performance.now();
		const create = `mutation ($input: MissionInput!) { createMission(input: $input) { id } }`;
		const { data } = await graphql(create, { siteId, pickup, dropoff });
		const created = performance.now();
		const assign = `mutation ($input: AssignMissionInput!) { assignMission(input: $input) { id } }`;
		await graphql(assign, { missionId: data.createMission.id, robotId });
		answers.push(created - start, performance.now() - created);
	};
	for (const [index, messages] of received.entries()) {
		const socket = io(API, { transports: ['websocket'], extraHeaders: { cookie } });
		cleanUp.push(async () => socket.disconnect());
		socket.on('robotUpdated', ({ id, serialNumber, stateAt, connection }) => {
			const name = nameOf(serialNumber, stateAt);
			if (stateAt && !messages.has(name)) messages.set(name, performance.now());
			if (index === 0 && connection === 'ONLINE' && stateAt) online.add(id);
		});
		if (index === 0) {
			// A robot that is done gets the next mission at once.
			socket.on('missionUpdated', ({ missionStatus, robotId }) => {
				if (!(missionStatus in ended)) return;
				ended[missionStatus]++;
				if (isWorking) giveMission(robotId).catch((error) => failures.push(error.message));
			});
		}
		const { ok } = await socket.timeout(5000).emitWithAck('joinSite', siteId);
		if (!ok) throw new Error('A browser could not join the site');
	}

	const nodes = roadMap.nodes.map(({ x, y }) => `${x},${y}`);
	const settings = {
		MANUFACTURER,
		SERIAL_NUMBER: serials[0],
		STARTS: serials.map((_, i) => nodes[i % nodes.length]).join(' '),
	};
	const variables = Object.entries(settings).flatMap(([name, value]) => ['-e', `${name}=${value}`]);
	const compose = ['compose', '-f', '../docker-compose.yml', '--profile', 'sim', 'run', '--build', '--rm', '-d'];
	cleanUp.push(() => run('docker', ['rm', '-f', CONTAINER]));
	await run('docker', [...compose, '--name', CONTAINER, ...variables, 'robot-simulator']);
	for (let tries = 0; online.size < ROBOTS; tries++) {
		if (tries > 150)
			throw new Error(`Only ${online.size} of ${ROBOTS} robots came online: too much for the API or this computer`);
		await sleep(200);
	}
	await Promise.all(robots.map(({ id }) => giveMission(id)));
	await sleep(WARM_UP * 1000);

	const [start, before] = [performance.now(), await usageOf(api.pid)];
	const containers = ['hannaru-postgres-1', 'hannaru-mosquitto-1', CONTAINER];
	const stats = sleep((SECONDS * 1000) / 2).then(() =>
		run('docker', ['stats', '--no-stream', '--format', '{{.Name}}: {{.CPUPerc}}, {{.MemUsage}}', ...containers]),
	);
	await sleep(SECONDS * 1000);
	const [end, after] = [performance.now(), await usageOf(api.pid)];
	const { stdout } = await stats;
	isWorking = false;
	await sleep(3000); // the last messages may still be on their way

	const messages = [...sent].filter(([, at]) => at >= start && at < end);
	const delays = received.flatMap((got) => messages.flatMap(([name, at]) => (got.has(name) ? got.get(name) - at : [])));
	const seconds = (end - start) / 1000;
	console.log(`${ROBOTS} robots, ${BROWSERS} browsers, ${seconds.toFixed(0)} s after a warm-up of ${WARM_UP} s`);
	console.log(`Reports of robots: ${messages.length} (${(messages.length / seconds).toFixed(1)} a second)`);
	console.log(
		`Not shown in a browser after 3 s: ${messages.length * BROWSERS - delays.length} of ${messages.length * BROWSERS}`,
	);
	// The API and this script get a message from the broker at about the same moment, so both ends use one clock.
	console.log(`Broker to browser, ms (50 / 95 / 99 / 100 %): ${inMs(delays)}`);
	console.log(`Create or assign a mission, ms (50 / 95 / 99 / 100 %): ${inMs(answers)} (${answers.length} commands)`);
	console.log(
		`Missions ended since the start: ${JSON.stringify(ended)}, commands refused: ${failures.length}`,
		...new Set(failures),
	);
	console.log(
		`API: ${(((after.cpu - before.cpu) / seconds) * 100).toFixed(1)}% of one core, ${after.megabytes.toFixed(0)} MB`,
	);
	console.log(stdout.trim());
};

try {
	await measure();
} finally {
	for (const step of cleanUp.toReversed()) await step().catch((error) => console.error(error.message));
}
