import { randomUUID } from 'node:crypto';
import { connectAsync, type MqttClient } from 'mqtt';
import { io } from 'socket.io-client';
import { nodeNear, type RoadMap, shortestPath } from '../src/libs/road-map.js';
import type { VdaHeader, VdaInstantActions, VdaOrder } from '../src/libs/types/vda5050.js';
import { addMember, addSite, graphql, type GraphqlAnswer, login, startTestApp, type TestApp } from './test-app.js';

const MANUFACTURER = `e2e-${randomUUID().slice(0, 8)}`;
const FIELDS = `id missionStatus robotId failureCode version`;

interface FakeRobot {
	id: string;
	serialNumber: string;
	orders: (VdaHeader & VdaOrder)[];
	cancels: (VdaHeader & VdaInstantActions)[];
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
	const robot = { id, serialNumber, orders: [], cancels: [] };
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

const mqttConnection = async () => {
	const { MqttConnection } = await import('../src/mqtt/mqtt.connection.js');
	return test.app.get(MqttConnection);
};

/** What a robot reports while it works on the order. */
const working = (missionId: string) => ({
	orderId: missionId,
	nodeStates: [{ nodeId: 'A3', sequenceId: 6, released: true }],
	actionStates: actions(missionId, 'RUNNING', 'WAITING'),
});

const done = (missionId: string) => ({ orderId: missionId, actionStates: actions(missionId, 'FINISHED', 'FINISHED') });

/** The answer to our cancelOrder. */
const cancelState = (missionId: string, actionStatus: string) => ({
	instantActionStates: [{ actionId: `${missionId}:cancelOrder`, actionType: 'cancelOrder', actionStatus }],
});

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
		const received = topic.endsWith('/order') ? robot?.orders : robot?.cancels;
		received?.push(JSON.parse(payload.toString()));
	});
	await mqtt.subscribeAsync(['order', 'instantActions'].map((name) => `vda5050/v3/${MANUFACTURER}/+/${name}`));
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

it('asks the robot to stop, and cancels only when the robot has stopped', async () => {
	const { robot, missionId } = await start();
	await report(robot, working(missionId));
	expect((await cancel(missionId)).data.cancelMission).toMatchObject({ missionStatus: 'CANCELLING' });
	await vi.waitFor(() => expect(robot.cancels).toHaveLength(1));
	expect(robot.cancels[0]).toMatchObject({
		headerId: 0,
		serialNumber: robot.serialNumber,
		actions: [
			{
				actionType: 'cancelOrder',
				actionId: `${missionId}:cancelOrder`,
				blockingType: 'NONE',
				actionParameters: [{ key: 'orderId', value: missionId }],
			},
		],
	});

	await report(robot, working(missionId)); // sent before the request arrived
	const stopping = { ...working(missionId), actionStates: actions(missionId, 'FAILED', 'FAILED') };
	await report(robot, { ...stopping, ...cancelState(missionId, 'RUNNING') });
	expect(await read(missionId)).toEqual({ missionStatus: 'CANCELLING', failureCode: null });
	expect((await assign(await createMission(), robot.id)).code).toBe('ROBOT_BUSY');

	const stopped = { ...stopping, nodeStates: [], ...cancelState(missionId, 'FINISHED') };
	await report(robot, stopped);
	expect(await read(missionId)).toEqual({ missionStatus: 'CANCELLED', failureCode: null });
	expect((await cancel(missionId)).code).toBe('MISSION_CLOSED');

	const next = await createMission();
	expect((await assign(next, robot.id)).code).toBeUndefined();
	await report(robot, stopped); // the old cancellation says nothing about the new mission
	expect((await read(next)).missionStatus).toBe('ASSIGNED');
});

it('completes a mission when the cancellation came too late', async () => {
	const { robot, missionId } = await start();
	await report(robot, working(missionId));
	await cancel(missionId);
	await report(robot, { ...done(missionId), ...cancelState(missionId, 'FAILED') });
	expect((await read(missionId)).missionStatus).toBe('COMPLETED');
});

it('repeats a lost cancellation, and believes a robot that has no such order', async () => {
	const { robot, missionId } = await start(); // the order got lost
	await cancel(missionId);
	await report(robot, {}); // no word about the cancellation, so it is sent once more
	expect((await read(missionId)).missionStatus).toBe('CANCELLING');
	await vi.waitFor(() => expect(robot.cancels).toHaveLength(2));
	expect(robot.cancels[1].actions).toEqual(robot.cancels[0].actions);

	const noOrder = rejection('NO_ORDER_TO_CANCEL', 'actionId', `${missionId}:cancelOrder`);
	await report(robot, { ...noOrder, ...cancelState(missionId, 'FAILED') });
	expect(await read(missionId)).toEqual({ missionStatus: 'CANCELLED', failureCode: null });
});

it('still tells why a mission failed while it was being cancelled', async () => {
	const { robot, missionId } = await start();
	await cancel(missionId);
	await report(robot, rejection('START_NODE_OUT_OF_RANGE', 'orderId', missionId));
	expect(await read(missionId)).toEqual({ missionStatus: 'FAILED', failureCode: 'START_NODE_OUT_OF_RANGE' });
});

it('remembers a cancellation until the robot can hear it', async () => {
	const { robot, missionId } = await start();
	await report(robot, working(missionId));
	const connection = await mqttConnection();
	const connected = vi.spyOn(connection, 'isConnected', 'get').mockReturnValue(false);
	expect((await cancel(missionId)).data.cancelMission).toMatchObject({ missionStatus: 'CANCELLING' });
	connected.mockRestore();
	expect(robot.cancels).toEqual([]);

	await report(robot, working(missionId));
	await vi.waitFor(() => expect(robot.cancels).toHaveLength(1));
	await report(robot, { ...working(missionId), ...cancelState(missionId, 'RUNNING') });
	expect(robot.cancels).toHaveLength(1); // the robot has answered
});

it('keeps every status of a mission with its time, but nothing of an attempt that was undone', async () => {
	const historyOf = async (missionId: string) => {
		const query = `query ($input: MissionHistoryInquiry!) { getMissionHistory(input: $input) {
			${FIELDS} createdAt events { missionStatus createdAt }
		} }`;
		const { data } = await graphql(test, query, cookie, { siteId });
		return data.getMissionHistory.find(({ id }: { id: string }) => id === missionId);
	};
	const [robot, missionId] = await Promise.all([addRobot(), createMission()]);
	const connected = vi.spyOn(await mqttConnection(), 'isConnected', 'get').mockReturnValue(false);
	expect((await assign(missionId, robot.id)).code).toBe('ORDER_NOT_SENT');
	connected.mockRestore();
	await assign(missionId, robot.id);
	await report(robot, working(missionId));
	await report(robot, working(missionId)); // nothing new
	await cancel(missionId);
	expect(await historyOf(missionId)).toBeUndefined(); // still open
	await report(robot, rejection('START_NODE_OUT_OF_RANGE', 'orderId', missionId));

	const { createdAt, events, ...mission } = await historyOf(missionId);
	expect(mission).toMatchObject({ robotId: robot.id, failureCode: 'START_NODE_OUT_OF_RANGE' });
	const statuses = events.map(({ missionStatus }: { missionStatus: string }) => missionStatus);
	expect(statuses).toEqual(['PENDING', 'ASSIGNED', 'ACCEPTED', 'CANCELLING', 'FAILED']);
	const times = [createdAt, ...events.map((event: { createdAt: string }) => event.createdAt), new Date().toISOString()];
	expect(times).toEqual(times.toSorted());
});

describe('silent robots', () => {
	/** Pretends that we have been listening for so long. */
	const listenFor = async (seconds: number): Promise<void> => {
		vi.spyOn(await mqttConnection(), 'listeningSeconds', 'get').mockReturnValue(seconds);
	};
	const age = (missionId: string, seconds: number): Promise<unknown> =>
		test.db.query(`UPDATE "missions" SET "assignedAt" = now() - $2 * interval '1 second' WHERE "id" = $1`, [
			missionId,
			seconds,
		]);
	const silence = ({ id }: FakeRobot, seconds: number): Promise<unknown> =>
		test.db.query(`UPDATE "robots" SET "reportedAt" = now() - $2 * interval '1 second' WHERE "id" = $1`, [id, seconds]);
	/** Longer than the period of the watch. */
	const watchTwice = () => new Promise((resolve) => setTimeout(resolve, 2500));
	const alarmsOf = async (missionId: string, as = cookie): Promise<{ id: string; alarmCode: string }[]> => {
		const query = `query ($input: AlarmsInquiry!) { getAlarms(input: $input) { id alarmCode mission { id pickup } } }`;
		const { data } = await graphql(test, query, as, { siteId });
		return data.getAlarms.filter(({ mission }: { mission: { id: string } }) => mission.id === missionId);
	};
	const acknowledge = (alarmId: string, as = cookie): Promise<GraphqlAnswer> =>
		graphql(
			test,
			`
				mutation ($input: AcknowledgeAlarmInput!) {
					acknowledgeAlarm(input: $input) {
						version
					}
				}
			`,
			as,
			{
				alarmId,
			},
		);

	afterEach(() => vi.restoreAllMocks());

	it('fails a mission that is not accepted in time, raises one alarm and frees the robot', async () => {
		const [late, fresh] = [await start(), await start()];
		await age(late.missionId, 11);
		await listenFor(20);
		await watchTwice();
		expect(await read(late.missionId)).toEqual({ missionStatus: 'FAILED', failureCode: 'NOT_ACCEPTED' });
		expect((await read(fresh.missionId)).missionStatus).toBe('ASSIGNED');
		expect(await alarmsOf(late.missionId)).toMatchObject([{ alarmCode: 'NOT_ACCEPTED' }]);
		expect(await alarmsOf(fresh.missionId)).toEqual([]);
		expect((await assign(await createMission(), late.robot.id)).code).toBeUndefined();
	});

	it('fails a mission whose robot has fallen silent, but not when we have just started to listen', async () => {
		const [lost, alive, stopping] = [await start(), await start(), await start()];
		for (const { robot, missionId } of [lost, alive, stopping]) await report(robot, working(missionId));
		await cancel(stopping.missionId);
		await silence(lost.robot, 61);
		await silence(stopping.robot, 61);
		await silence(alive.robot, 50);

		await listenFor(20);
		await watchTwice();
		expect((await read(lost.missionId)).missionStatus).toBe('ACCEPTED');

		await listenFor(70);
		await vi.waitFor(async () => expect((await read(lost.missionId)).failureCode).toBe('ROBOT_LOST'), {
			timeout: 3000,
		});
		expect(await read(stopping.missionId)).toEqual({ missionStatus: 'FAILED', failureCode: 'ROBOT_LOST' });
		expect((await read(alive.missionId)).missionStatus).toBe('ACCEPTED');
	});

	it('stops a robot that comes back with an order of a closed mission, and nobody else', async () => {
		const { robot, missionId } = await start();
		await test.db.query(`UPDATE "missions" SET "missionStatus" = 'FAILED' WHERE "id" = $1`, [missionId]);
		await report(robot, working(missionId));
		await vi.waitFor(() => expect(robot.cancels).toHaveLength(1));
		expect(robot.cancels[0].actions[0].actionParameters).toEqual([{ key: 'orderId', value: missionId }]);
		await report(robot, { ...working(missionId), ...cancelState(missionId, 'RUNNING') });
		await report(robot, { orderId: missionId, ...cancelState(missionId, 'FINISHED') });
		expect(robot.cancels).toHaveLength(1);

		const other = await addRobot();
		const waiting = await createMission(); // looks like this while its assignment is not committed yet
		for (const orderId of [waiting, randomUUID(), 'made-by-hand']) await report(other, working(orderId));
		expect(other.cancels).toEqual([]);
	});

	it('raises an alarm for every failure, live, and lets one member of the site acknowledge it', async () => {
		const otherSite = await addSite(test, 'E2E-B');
		await addMember(test, 'operator-a', 'OPERATOR', [siteId]);
		await addMember(test, 'operator-b', 'OPERATOR', [otherSite]);
		const [operator, foreigner] = await Promise.all(['operator-a', 'operator-b'].map((id) => login(test, id)));
		const received: { alarmCode: string; acknowledgedAt: string | null; mission: { id: string } }[] = [];
		const socket = io(test.url, { transports: ['websocket'], extraHeaders: { cookie: operator } });
		socket.on('alarmUpdated', (alarm) => received.push(alarm));
		expect(await socket.timeout(5000).emitWithAck('joinSite', siteId)).toEqual({ ok: true });

		const { robot, missionId } = await start();
		await report(robot, rejection('START_NODE_OUT_OF_RANGE', 'orderId', missionId));
		const [{ id }] = await alarmsOf(missionId, operator);
		expect((await acknowledge(id, foreigner)).code).toBe('FORBIDDEN');
		expect((await acknowledge(randomUUID())).code).toBe('FORBIDDEN');
		const query = `query ($input: AlarmsInquiry!) { getAlarms(input: $input) { id } }`;
		expect((await graphql(test, query, foreigner, { siteId })).code).toBe('FORBIDDEN');

		const answers = await Promise.all(Array.from({ length: 5 }, () => acknowledge(id, operator)));
		expect(answers.map(({ code }) => code ?? 'ok').toSorted()).toEqual([...Array(4).fill('ALARM_ACKNOWLEDGED'), 'ok']);
		expect(await alarmsOf(missionId)).toEqual([]);
		const [saved] = await test.db.query(
			`SELECT m."loginId" FROM "alarms" a JOIN "members" m ON m."id" = a."acknowledgedById" WHERE a."id" = $1`,
			[id],
		);
		expect(saved.loginId).toBe('operator-a');

		// Missions that earlier tests left without an answer may raise alarms of their own meanwhile.
		const own = () => received.filter(({ mission }) => mission.id === missionId);
		await vi.waitFor(() => expect(own()).toHaveLength(2));
		expect(own()).toMatchObject([
			{ alarmCode: 'START_NODE_OUT_OF_RANGE', acknowledgedAt: null },
			{ acknowledgedAt: expect.any(String) },
		]);
		socket.disconnect();
	});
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
	const [robot, missionId] = [await addRobot(), await createMission()];
	const connected = vi.spyOn(await mqttConnection(), 'isConnected', 'get').mockReturnValue(false);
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
