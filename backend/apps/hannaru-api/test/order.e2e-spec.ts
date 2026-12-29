import { randomUUID } from 'node:crypto';
import { connectAsync, type MqttClient } from 'mqtt';
import { nodeNear, type RoadMap, shortestPath } from '../src/libs/road-map.js';
import type { VdaHeader, VdaOrder } from '../src/libs/types/vda5050.js';
import { addMember, addSite, graphql, type GraphqlAnswer, login, startTestApp, type TestApp } from './test-app.js';

const MANUFACTURER = `e2e-${randomUUID().slice(0, 8)}`;
const FIELDS = `id missionStatus robotId failureCode version`;

interface FakeRobot {
	id: string;
	serialNumber: string;
	orders: (VdaHeader & VdaOrder)[];
}

let test: TestApp;
let mqtt: MqttClient;
let siteId: string;
let cookie: string;
let clock = Date.now();
const robots: FakeRobot[] = [];

const addRobot = async (x: number | null = 6): Promise<FakeRobot> => {
	const serialNumber = randomUUID();
	const [{ id }] = await test.db.query(
		`INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "connection", "x", "y", "version")
		 VALUES ($1, 'e2e', $2, $3, 'ONLINE', $4, 4, 1) RETURNING "id"`,
		[siteId, MANUFACTURER, serialNumber, x],
	);
	const robot = { id, serialNumber, orders: [] };
	robots.push(robot);
	return robot;
};

const createMission = async (pickup = 'A1', dropoff = 'A3'): Promise<string> => {
	const query = `mutation ($input: MissionInput!) { createMission(input: $input) { id } }`;
	return (await graphql(test, query, cookie, { siteId, pickup, dropoff })).data.createMission.id;
};

const assign = (missionId: string, robotId: string): Promise<GraphqlAnswer> =>
	graphql(test, `mutation ($input: AssignMissionInput!) { assignMission(input: $input) { ${FIELDS} } }`, cookie, {
		missionId,
		robotId,
	});

const cancel = (missionId: string): Promise<GraphqlAnswer> =>
	graphql(test, `mutation ($input: CancelMissionInput!) { cancelMission(input: $input) { ${FIELDS} } }`, cookie, {
		missionId,
	});

/** A robot with an order that it was just sent. */
const start = async (): Promise<{ robot: FakeRobot; missionId: string }> => {
	const [robot, missionId] = await Promise.all([addRobot(), createMission()]);
	expect((await assign(missionId, robot.id)).code).toBeUndefined();
	return { robot, missionId };
};

const read = async (missionId: string): Promise<{ missionStatus: string; failureCode: string | null }> => {
	const [mission] = await test.db.query(`SELECT "missionStatus", "failureCode" FROM "missions" WHERE "id" = $1`, [
		missionId,
	]);
	return mission;
};

/** Reports a state and waits until the API has handled it. */
const report = async (
	{ id, serialNumber }: FakeRobot,
	change: object,
	timestamp = new Date(clock++),
): Promise<void> => {
	const state = {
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
		mobileRobotPosition: { x: 6, y: 4, theta: 0, mapId: 'E2E-A', localized: true },
		powerSupply: { stateOfCharge: 80, charging: false },
		operatingMode: 'AUTOMATIC',
		errors: [],
		safetyState: { activeEmergencyStop: 'NONE', fieldViolation: false },
		...change,
	};
	const topic = `vda5050/v3/${MANUFACTURER}/${serialNumber}`;
	await mqtt.publishAsync(`${topic}/state`, JSON.stringify(state));
	// The API handles messages one after another, so once it knows this connection it is done with the state.
	for (const connectionState of ['HIBERNATING', 'ONLINE']) {
		const { headerId, version, manufacturer } = state;
		const message = { headerId, timestamp: new Date(clock++), version, manufacturer, serialNumber, connectionState };
		await mqtt.publishAsync(`${topic}/connection`, JSON.stringify(message), { qos: 1 });
		await vi.waitFor(async () => {
			const [robot] = await test.db.query(`SELECT "connection" FROM "robots" WHERE "id" = $1`, [id]);
			expect(robot.connection).toBe(connectionState);
		});
	}
};

const actions = (missionId: string, pick: string, drop: string) => [
	{ actionId: `${missionId}:pick`, actionType: 'pick', actionStatus: pick },
	{ actionId: `${missionId}:drop`, actionType: 'drop', actionStatus: drop },
];

/** What a robot reports while it works on the order. */
const working = (missionId: string) => ({
	orderId: missionId,
	nodeStates: [{ nodeId: 'A3', sequenceId: 6, released: true }],
	actionStates: actions(missionId, 'RUNNING', 'WAITING'),
});

const done = (missionId: string) => ({ orderId: missionId, actionStates: actions(missionId, 'FINISHED', 'FINISHED') });

const rejection = (errorType: string, referenceKey: string, referenceValue: string) => ({
	errors: [{ errorType, errorLevel: 'WARNING', errorReferences: [{ referenceKey, referenceValue }] }],
});

beforeAll(async () => {
	test = await startTestApp();
	siteId = await addSite(test, 'E2E-A');
	await addMember(test, 'manager', 'SITE_MANAGER', [siteId]);
	cookie = await login(test, 'manager');
	mqtt = await connectAsync(process.env.MQTT_URL!);
	mqtt.on('message', (topic, payload) => {
		const robot = robots.find(({ serialNumber }) => topic.split('/')[3] === serialNumber);
		robot?.orders.push(JSON.parse(payload.toString()));
	});
	await mqtt.subscribeAsync(`vda5050/v3/${MANUFACTURER}/+/order`);
});

afterAll(async () => {
	for (const { serialNumber } of robots) {
		await mqtt.publishAsync(`vda5050/v3/${MANUFACTURER}/${serialNumber}/connection`, '', { retain: true, qos: 1 });
	}
	await mqtt?.endAsync();
	await test?.app.close();
});

it('sends the robot one order along the road: first the pickup, then the dropoff', async () => {
	const robot = await addRobot(16.4); // 40 cm from A1
	const missionId = await createMission('A3', 'A2');
	expect((await assign(missionId, robot.id)).data.assignMission).toMatchObject({ missionStatus: 'ASSIGNED' });

	await vi.waitFor(() => expect(robot.orders).toHaveLength(1));
	const [order] = robot.orders;
	expect(order).toMatchObject({
		headerId: 0,
		version: '3.0.1',
		serialNumber: robot.serialNumber,
		orderId: missionId,
		orderUpdateId: 0,
	});
	const nodes = order.nodes.map(({ nodeId, sequenceId, released, nodePosition, actions: [action] }) => [
		nodeId,
		sequenceId,
		released,
		nodePosition,
		action?.actionType,
	]);
	expect(nodes).toEqual([
		['A1', 0, true, { x: 16, y: 4, mapId: 'E2E-A' }, undefined],
		['A2', 2, true, { x: 26, y: 4, mapId: 'E2E-A' }, undefined],
		['A3', 4, true, { x: 36, y: 4, mapId: 'E2E-A' }, 'pick'],
		['A2', 6, true, { x: 26, y: 4, mapId: 'E2E-A' }, 'drop'],
	]);
	expect(order.edges.map(({ edgeId, sequenceId }) => [edgeId, sequenceId])).toEqual([
		['A1-A2', 1],
		['A2-A3', 3],
		['A3-A2', 5],
	]);
});

it('moves a mission on only when the robot itself reports it', async () => {
	const { robot, missionId } = await start();
	await report(robot, {}); // the robot is there, but says nothing about the order
	expect((await read(missionId)).missionStatus).toBe('ASSIGNED');

	await report(robot, working(missionId));
	expect((await read(missionId)).missionStatus).toBe('ACCEPTED');
	expect((await assign(await createMission(), robot.id)).code).toBe('ROBOT_BUSY');

	await report(robot, { orderId: missionId, actionStates: actions(missionId, 'FINISHED', 'RUNNING') });
	expect((await read(missionId)).missionStatus).toBe('ACCEPTED'); // at the last node, but still unloading

	await report(robot, done(missionId));
	expect(await read(missionId)).toEqual({ missionStatus: 'COMPLETED', failureCode: null });

	const next = await createMission();
	expect((await assign(next, robot.id)).code).toBeUndefined();
	await report(robot, done(missionId)); // still the old order
	expect((await read(next)).missionStatus).toBe('ASSIGNED');
	expect(robot.orders.map(({ headerId }) => headerId)).toEqual([0, 1]);
});

it('completes a mission although the report of the acceptance was lost', async () => {
	const { robot, missionId } = await start();
	await report(robot, done(missionId));
	expect((await read(missionId)).missionStatus).toBe('COMPLETED');
});

it('ignores late reports and reports of another robot', async () => {
	const { robot, missionId } = await start();
	const other = await addRobot();
	await report(robot, {});
	await report(robot, working(missionId), new Date(clock - 60_000));
	await report(other, working(missionId));
	expect((await read(missionId)).missionStatus).toBe('ASSIGNED');
});

it('fails a mission with the reason of the robot, and frees the robot', async () => {
	const { robot, missionId } = await start();
	await report(robot, rejection('OTHER_ORDER_ACTIVE', 'orderId', randomUUID())); // about another order
	expect((await read(missionId)).missionStatus).toBe('ASSIGNED');
	await report(robot, rejection('START_NODE_OUT_OF_RANGE', 'orderId', missionId));
	expect(await read(missionId)).toEqual({ missionStatus: 'FAILED', failureCode: 'START_NODE_OUT_OF_RANGE' });

	const second = await createMission();
	expect((await assign(second, robot.id)).code).toBeUndefined();
	await report(robot, rejection('INVALID_ORDER_ACTION', 'actionId', `${second}:pick`));
	expect(await read(second)).toEqual({ missionStatus: 'FAILED', failureCode: 'INVALID_ORDER_ACTION' });
});

it('fails an accepted mission when an action fails or the robot has lost the order', async () => {
	const [failing, forgetting] = [await start(), await start()];
	for (const { robot, missionId } of [failing, forgetting]) await report(robot, working(missionId));

	const actionStates = actions(failing.missionId, 'FAILED', 'WAITING');
	await report(failing.robot, { ...working(failing.missionId), actionStates });
	expect(await read(failing.missionId)).toEqual({ missionStatus: 'FAILED', failureCode: 'ACTION_FAILED' });

	await report(forgetting.robot, {}); // restarted
	expect(await read(forgetting.missionId)).toEqual({ missionStatus: 'FAILED', failureCode: 'ORDER_LOST' });
});

it('does not cancel a mission that the robot has accepted, however old it is', async () => {
	const { robot, missionId } = await start();
	await report(robot, working(missionId));
	await test.db.query(`UPDATE "missions" SET "assignedAt" = now() - interval '1 hour' WHERE "id" = $1`, [missionId]);
	expect((await cancel(missionId)).code).toBe('MISSION_WITH_ROBOT');
	expect((await read(missionId)).missionStatus).toBe('ACCEPTED');
});

it('sends nothing when the robot is not on the road, and leaves the mission waiting', async () => {
	const missionId = await createMission();
	for (const robot of [await addRobot(11), await addRobot(null)]) {
		expect((await assign(missionId, robot.id)).code).toBe('ROBOT_OFF_ROAD');
		expect(robot.orders).toEqual([]);
	}
	expect((await read(missionId)).missionStatus).toBe('PENDING');
});

it('leaves the mission waiting and the robot free when the order cannot be sent', async () => {
	const { MqttConnection } = await import('../src/mqtt/mqtt.connection.js');
	const [robot, missionId] = [await addRobot(), await createMission()];
	const connected = vi.spyOn(test.app.get(MqttConnection), 'isConnected', 'get').mockReturnValue(false);
	expect((await assign(missionId, robot.id)).code).toBe('ORDER_NOT_SENT');
	connected.mockRestore();
	expect((await read(missionId)).missionStatus).toBe('PENDING');
	expect((await assign(missionId, robot.id)).code).toBeUndefined();
	await vi.waitFor(() => expect(robot.orders).toHaveLength(1));
});

it('finds the shortest road, not the one with the fewest nodes', () => {
	const map: RoadMap = {
		nodes: [
			{ id: 'a', x: 0, y: 0 },
			{ id: 'between', x: 5, y: 0 },
			{ id: 'b', x: 10, y: 0 },
			{ id: 'c', x: 20, y: 0 },
			{ id: 'far', x: 10, y: 90 },
			{ id: 'island', x: 50, y: 0 },
		],
		roads: [
			['a', 'far'],
			['far', 'c'],
			['a', 'between'],
			['b', 'between'],
			['c', 'b'],
		],
	};
	const ids = (from: string, to: string) => shortestPath(map, from, to)?.map(({ id }) => id);

	expect(ids('a', 'c')).toEqual(['a', 'between', 'b', 'c']); // 20 m, although `far` has fewer nodes
	expect(ids('c', 'a')).toEqual(['c', 'b', 'between', 'a']);
	expect(ids('a', 'a')).toEqual(['a']);
	expect(ids('a', 'island')).toBeUndefined();
	expect(nodeNear(map, { x: 9, y: 0 }, 5)?.id).toBe('b');
	expect(nodeNear(map, { x: 9, y: 40 }, 5)).toBeUndefined();
});
