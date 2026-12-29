import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { connectAsync, type MqttClient } from 'mqtt';
import { io, type Socket } from 'socket.io-client';
import { startTestApp, type TestApp } from './test-app.js';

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
const sockets: Socket[] = [];

const addSite = async (code: string): Promise<string> => {
	const [{ id }] = await test.db.query(
		`INSERT INTO "sites" ("siteCode", "siteNameKo", "siteNameEn", "mapWidth", "mapHeight")
		 VALUES ($1, $1, $1, 120, 60) RETURNING "id"`,
		[code],
	);
	return id;
};

const addRobot = (siteId: string, serialNumber: string): Promise<unknown> =>
	test.db.query(
		`INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "version") VALUES ($1, $3, $2, $3, 1)`,
		[siteId, MANUFACTURER, serialNumber],
	);

const getRobots = async (siteId: string): Promise<LiveRobot[]> => {
	const response = await fetch(`${test.url}/graphql`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			query: `query ($input: RobotsInquiry!) {
				getRobots(input: $input) { id siteId serialNumber connection x y stateAt }
			}`,
			variables: { input: { siteId } },
		}),
	});
	const { data, errors } = (await response.json()) as { data: { getRobots: LiveRobot[] }; errors?: unknown };
	expect(errors).toBeUndefined();
	return data.getRobots;
};

/** Opens a browser-like connection to one site and collects everything it receives. */
const watchSite = async (siteId: string): Promise<LiveRobot[]> => {
	const received: LiveRobot[] = [];
	const socket = io(test.url, { transports: ['websocket'] });
	sockets.push(socket);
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

beforeAll(async () => {
	test = await startTestApp();
	robotClient = await connectAsync(process.env.MQTT_URL!);
	siteA = await addSite('E2E-A');
	siteB = await addSite('E2E-B');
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

it('shows a simulated robot moving, keeps its position, and notices when it is lost', async () => {
	const docker = promisify(execFile);
	const container = `hannaru-${MANUFACTURER}`;
	const received = await watchSite(siteA);
	const ofSimulator = () => received.filter(({ serialNumber }) => serialNumber === 'SIM-1');

	// The same image that `docker compose --profile sim up` starts.
	const environment = [`MANUFACTURER=${MANUFACTURER}`, 'SERIAL_NUMBER=SIM-1', 'MAP_ID=E2E-A'].flatMap((e) => ['-e', e]);
	const run = ['compose', '-f', '../docker-compose.yml', '--profile', 'sim', 'run', '--rm', '-d', '--name', container];
	await docker('docker', run.concat(environment, 'robot-simulator'));
	try {
		await vi.waitFor(() => expect(new Set(ofSimulator().flatMap(({ x }) => x ?? [])).size).toBeGreaterThanOrEqual(3), {
			timeout: 10_000,
			interval: 100,
		});
		expect(ofSimulator().at(-1)?.connection).toBe('ONLINE');

		const saved = (await getRobots(siteA)).find(({ serialNumber }) => serialNumber === 'SIM-1');
		expect(saved).toMatchObject({ connection: 'ONLINE', y: 4 });
		expect(saved?.x).toBeGreaterThan(6);
	} finally {
		await docker('docker', ['kill', container]);
	}
	await vi.waitFor(() => expect(ofSimulator().at(-1)?.connection).toBe('CONNECTION_BROKEN'), { timeout: 10_000 });
	const versions = ofSimulator().map(({ version }) => version);
	expect(versions).toEqual(versions.toSorted((a, b) => a - b));
	expect(new Set(versions).size).toBe(versions.length);
	// Remove the retained last will, so that the broker does not keep test robots.
	await robotClient.publishAsync(`vda5050/v3/${MANUFACTURER}/SIM-1/connection`, '', { retain: true, qos: 1 });
});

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
	const socket = io(test.url, { transports: ['websocket'] });
	sockets.push(socket);
	for (const siteId of [randomUUID(), 'E2E-A', null]) {
		expect(await socket.timeout(5000).emitWithAck('joinSite', siteId)).toEqual({ ok: false });
	}
});
