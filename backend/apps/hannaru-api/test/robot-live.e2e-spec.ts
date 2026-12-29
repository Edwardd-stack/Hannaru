import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { connectAsync, type MqttClient } from 'mqtt';
import { io, type Socket } from 'socket.io-client';
import { addMember, addSite, graphql, login, startTestApp, type TestApp } from './test-app.js';

// Another manufacturer than the development robots, which may use the same broker at the same time.
const MANUFACTURER = `e2e-${randomUUID().slice(0, 8)}`;

interface LiveRobot {
	id: string;
	siteId: string;
	serialNumber: string;
	connection: string;
	x: number | null;
	y: number | null;
	stateAt: string | null;
	version: number;
}

let test: TestApp;
let robotClient: MqttClient;
let siteA: string;
let siteB: string;
let cookie: string;
let manager: string;
const sockets: Socket[] = [];

const addRobot = (siteId: string, serialNumber: string): Promise<unknown> =>
	test.db.query(
		`INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "version") VALUES ($1, $3, $2, $3, 1)`,
		[siteId, MANUFACTURER, serialNumber],
	);

const getRobots = async (siteId: string): Promise<LiveRobot[]> => {
	const query = `query ($input: RobotsInquiry!) {
		getRobots(input: $input) { id siteId serialNumber connection x y stateAt }
	}`;
	const { data, code } = await graphql(test, query, cookie, { siteId });
	expect(code).toBeUndefined();
	return data.getRobots;
};

const openSocket = (): Socket => {
	const socket = io(test.url, { transports: ['websocket'], extraHeaders: { cookie } });
	sockets.push(socket);
	return socket;
};

/** Opens a browser-like connection to one site and collects everything it receives. */
const watchSite = async (siteId: string): Promise<LiveRobot[]> => {
	const received: LiveRobot[] = [];
	const socket = openSocket();
	socket.on('robotUpdated', (robot: LiveRobot) => received.push(robot));
	expect(await socket.timeout(5000).emitWithAck('joinSite', siteId)).toEqual({ ok: true });
	return received;
};

const stateMessage = (serialNumber: string, x: number, timestamp: Date) => ({
	headerId: 1,
	timestamp: timestamp.toISOString(),
	version: '3.0.1',
	manufacturer: MANUFACTURER,
	serialNumber,
	orderId: '',
	orderUpdateId: 0,
	lastNodeId: '',
	lastNodeSequenceId: 0,
	nodeStates: [],
	edgeStates: [],
	actionStates: [],
	instantActionStates: [],
	driving: true,
	mobileRobotPosition: { x, y: 4, theta: 0, mapId: 'E2E-A', localized: true },
	powerSupply: { stateOfCharge: 80, charging: false },
	operatingMode: 'AUTOMATIC',
	errors: [],
	safetyState: { activeEmergencyStop: 'NONE', fieldViolation: false },
});

const publishState = (serialNumber: string, body: unknown): Promise<unknown> =>
	robotClient.publishAsync(`vda5050/v3/${MANUFACTURER}/${serialNumber}/state`, JSON.stringify(body));

const docker = promisify(execFile);

/** Starts the same image as `docker compose --profile sim up`: one robot for every start. */
const startSimulator = (container: string, serial: string, starts: string, speed: number): Promise<unknown> => {
	const environment = {
		MANUFACTURER,
		SERIAL_NUMBER: serial,
		MAP_ID: 'E2E-A',
		STARTS: starts,
		SPEED: speed,
	};
	const run = ['compose', '-f', '../docker-compose.yml', '--profile', 'sim', 'run', '--rm', '-d', '--name', container];
	const variables = Object.entries(environment).flatMap(([name, value]) => ['-e', `${name}=${value}`]);
	return docker('docker', run.concat(variables, 'robot-simulator'));
};

beforeAll(async () => {
	test = await startTestApp();
	robotClient = await connectAsync(process.env.MQTT_URL!);
	siteA = await addSite(test, 'E2E-A');
	siteB = await addSite(test, 'E2E-B');
	await addMember(test, 'both-sites', 'OPERATOR', [siteA, siteB]);
	cookie = await login(test, 'both-sites');
	await addMember(test, 'manager-a', 'SITE_MANAGER', [siteA]);
	manager = await login(test, 'manager-a');
	await addRobot(siteA, 'SIM-1');
	await addRobot(siteA, 'A-1');
	await addRobot(siteB, 'B-1');
});

afterAll(async () => {
	for (const socket of sockets) socket.disconnect();
	await robotClient?.endAsync();
	await test?.app.close();
});

it('has a database schema that matches the entities', async () => {
	const { upQueries } = await test.db.driver.createSchemaBuilder().log();
	expect(upQueries.map(({ query }) => query)).toEqual([]);
});

it('lets a simulated robot carry out one mission and cancel another, shows it live, and notices when the robot is lost', async () => {
	const container = `hannaru-${MANUFACTURER}`;
	const received = await watchSite(siteA);
	const missions: { missionStatus: string; version: number }[] = [];
	sockets.at(-1)!.on('missionUpdated', (mission) => missions.push(mission));
	const ofSimulator = () => received.filter(({ serialNumber }) => serialNumber === 'SIM-1');

	await startSimulator(container, 'SIM-1', '6,4', 8);
	try {
		await vi.waitFor(() => expect(ofSimulator().at(-1)).toMatchObject({ connection: 'ONLINE', x: 6, y: 4 }), {
			timeout: 10_000,
			interval: 100,
		});
		const create = `mutation ($input: MissionInput!) { createMission(input: $input) { id } }`;
		const created = await graphql(test, create, cookie, { siteId: siteA, pickup: 'A2', dropoff: 'A1' });
		const assign = `mutation ($input: AssignMissionInput!) { assignMission(input: $input) { id } }`;
		const input = { missionId: created.data.createMission.id, robotId: ofSimulator()[0].id };
		expect((await graphql(test, assign, cookie, input)).code).toBeUndefined();

		await vi.waitFor(() => expect(missions.at(-1)?.missionStatus).toBe('COMPLETED'), { timeout: 20_000 });
		expect(missions.map(({ missionStatus }) => missionStatus)).toEqual([
			'PENDING',
			'ASSIGNED',
			'ACCEPTED',
			'COMPLETED',
		]);
		const places = ofSimulator().flatMap(({ x }) => x ?? []);
		expect(Math.max(...places)).toBe(26); // at the pickup
		expect(new Set(places).size).toBeGreaterThan(4); // and on the way there and back

		const saved = (await getRobots(siteA)).find(({ serialNumber }) => serialNumber === 'SIM-1');
		expect(saved).toMatchObject({ connection: 'ONLINE', x: 16, y: 4 }); // at the dropoff

		missions.length = 0;
		const next = await graphql(test, create, cookie, { siteId: siteA, pickup: 'A3', dropoff: 'A1' });
		const missionId = next.data.createMission.id;
		expect((await graphql(test, assign, cookie, { ...input, missionId })).code).toBeUndefined();
		await vi.waitFor(() => expect(missions.at(-1)?.missionStatus).toBe('ACCEPTED'), { timeout: 5000 });
		const cancel = `mutation ($input: CancelMissionInput!) { cancelMission(input: $input) { missionStatus } }`;
		expect((await graphql(test, cancel, manager, { missionId })).code).toBeUndefined();
		await vi.waitFor(() => expect(missions.at(-1)?.missionStatus).toBe('CANCELLED'), { timeout: 10_000 });
		expect(missions.map(({ missionStatus }) => missionStatus)).toEqual([
			'PENDING',
			'ASSIGNED',
			'ACCEPTED',
			'CANCELLING',
			'CANCELLED',
		]);
		expect([26, 36]).toContain(ofSimulator().at(-1)?.x); // at a node, never between two
	} finally {
		await docker('docker', ['kill', container]);
	}
	await vi.waitFor(() => expect(ofSimulator().at(-1)?.connection).toBe('CONNECTION_BROKEN'), { timeout: 10_000 });
	const versions = ofSimulator().map(({ version }) => version);
	expect(versions).toEqual(versions.toSorted((a, b) => a - b));
	expect(new Set(versions).size).toBe(versions.length);
	// Remove the retained last will, so that the broker does not keep test robots.
	await robotClient.publishAsync(`vda5050/v3/${MANUFACTURER}/SIM-1/connection`, '', { retain: true, qos: 1 });
}, 45_000);

it('lets ten simulated robots work at the same time, each on its own mission', async () => {
	const container = `hannaru-${MANUFACTURER}-ten`;
	const serials = Array.from({ length: 10 }, (_, i) => `TEN-${String(i + 1).padStart(2, '0')}`);
	for (const serial of serials) await addRobot(siteA, serial);
	const received = await watchSite(siteA);
	const statuses = new Map<string, string>();
	sockets.at(-1)!.on('missionUpdated', ({ id, missionStatus }) => statuses.set(id, missionStatus));
	const latest = () => new Map(received.map((robot) => [robot.serialNumber, robot]));

	// Three start at the start, three at A1, two at A2 and two at A3.
	const starts = serials.map((_, i) => `${6 + (i % 4) * 10},4`);
	await startSimulator(container, 'TEN-01', starts.join(' '), 8);
	try {
		await vi.waitFor(
			() => {
				const places = serials.map((serial) => latest().get(serial)).map((robot) => [robot?.connection, robot?.x]);
				expect(places).toEqual(serials.map((_, i) => ['ONLINE', 6 + (i % 4) * 10]));
			},
			{ timeout: 10_000, interval: 100 },
		);
		const create = `mutation ($input: MissionInput!) { createMission(input: $input) { id } }`;
		const assign = `mutation ($input: AssignMissionInput!) { assignMission(input: $input) { id } }`;
		const missionIds = await Promise.all(
			serials.map(async (serial) => {
				const created = await graphql(test, create, cookie, { siteId: siteA, pickup: 'A2', dropoff: 'A3' });
				const missionId: string = created.data.createMission.id;
				const answer = await graphql(test, assign, cookie, { missionId, robotId: latest().get(serial)!.id });
				expect(answer.code).toBeUndefined();
				return missionId;
			}),
		);
		await vi.waitFor(() => expect(missionIds.map((id) => statuses.get(id))).toEqual(serials.map(() => 'COMPLETED')), {
			timeout: 20_000,
			interval: 100,
		});
		expect(serials.map((serial) => latest().get(serial)!.x)).toEqual(serials.map(() => 36)); // all at A3
	} finally {
		await docker('docker', ['stop', container]);
	}
	const connections = () => serials.map((serial) => latest().get(serial)!.connection);
	await vi.waitFor(() => expect(connections()).toEqual(serials.map(() => 'OFFLINE')), { timeout: 5000 });
	for (const serial of serials) {
		await robotClient.publishAsync(`vda5050/v3/${MANUFACTURER}/${serial}/connection`, '', { retain: true, qos: 1 });
	}
}, 60_000);

it('ignores duplicate, late, invalid and foreign messages', async () => {
	const received = await watchSite(siteA);
	const now = Date.now();
	const current = stateMessage('A-1', 20, new Date(now));

	await publishState('A-1', current);
	await publishState('A-1', { ...current, mobileRobotPosition: { ...current.mobileRobotPosition, x: 99 } }); // same time
	await publishState('A-1', stateMessage('A-1', 10, new Date(now - 1000))); // late
	await publishState('A-1', stateMessage('A-1', 98, new Date(now + 3_600_000))); // clock one hour ahead
	await publishState('A-1', { ...stateMessage('A-1', 97, new Date(now + 1)), powerSupply: undefined }); // not VDA 5050
	await publishState('A-1', stateMessage('SIM-1', 96, new Date(now + 2))); // header of another robot
	await robotClient.publishAsync(`vda5050/v3/${MANUFACTURER}/A-1/state`, 'not json');
	await publishState('A-1', stateMessage('A-1', 21, new Date(now + 3))); // correct again

	await vi.waitFor(() => expect(received.at(-1)?.x).toBe(21), { timeout: 5000 });
	expect(received.filter(({ serialNumber }) => serialNumber === 'A-1').map(({ x }) => x)).toEqual([20, 21]);
	expect((await getRobots(siteA)).find(({ serialNumber }) => serialNumber === 'A-1')?.x).toBe(21);
});

it('sends the robots of one site only to the browsers of that site', async () => {
	const [atA, atB] = [await watchSite(siteA), await watchSite(siteB)];
	await publishState('B-1', stateMessage('B-1', 50, new Date()));
	await publishState('A-1', stateMessage('A-1', 60, new Date()));

	await vi.waitFor(() => expect([atA.length, atB.length]).toEqual([1, 1]), { timeout: 5000 });
	expect([atA[0].serialNumber, atB[0].serialNumber]).toEqual(['A-1', 'B-1']);
	expect((await getRobots(siteB)).map(({ serialNumber }) => serialNumber)).toEqual(['B-1']);
});

it('refuses to join a site that does not exist', async () => {
	const socket = openSocket();
	for (const siteId of [randomUUID(), 'E2E-A', null]) {
		expect(await socket.timeout(5000).emitWithAck('joinSite', siteId)).toEqual({ ok: false });
	}
});

// The last test, because it forgets the roads of the sites.
it('can undo its last migration and run it again', async () => {
	await test.db.undoLastMigration();
	await test.db.runMigrations();
	const { upQueries } = await test.db.driver.createSchemaBuilder().log();
	expect(upQueries.map(({ query }) => query)).toEqual([]);
});
