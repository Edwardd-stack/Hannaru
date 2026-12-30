import { randomUUID } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { addMember, addSite, graphql, type GraphqlAnswer, login, startTestApp, type TestApp } from './test-app.js';

const FIELDS = `id siteId pickup dropoff missionStatus robotId version`;
const GET = `query ($input: MissionsInquiry!) { getMissions(input: $input) { ${FIELDS} } }`;
const CREATE = `mutation ($input: MissionInput!) { createMission(input: $input) { ${FIELDS} } }`;
const ASSIGN = `mutation ($input: AssignMissionInput!) { assignMission(input: $input) { ${FIELDS} } }`;
const CANCEL = `mutation ($input: CancelMissionInput!) { cancelMission(input: $input) { ${FIELDS} } }`;

let test: TestApp;
let siteA: string;
let siteB: string;
let operator: string;
let manager: string;
let foreigner: string;
const sockets: Socket[] = [];

/** A robot at the start of the road. No robot listens to its orders. */
const addRobot = async (siteId: string, connection = 'ONLINE'): Promise<string> => {
	const [{ id }] = await test.db.query(
		`INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "connection", "x", "y", "version")
		 VALUES ($1, 'e2e', 'e2e', $2, $3, 6, 4, 1) RETURNING "id"`,
		[siteId, randomUUID(), connection],
	);
	return id;
};

const createMission = async (): Promise<string> => {
	const { data } = await graphql(test, CREATE, operator, { siteId: siteA, pickup: 'A1', dropoff: 'A2' });
	return data.createMission.id;
};

const assign = (missionId: string, robotId: string, cookie = operator): Promise<GraphqlAnswer> =>
	graphql(test, ASSIGN, cookie, { missionId, robotId });

const cancel = (missionId: string, cookie = manager): Promise<GraphqlAnswer> =>
	graphql(test, CANCEL, cookie, { missionId });

/** Closes a mission as if its robot had confirmed the cancellation. No robot answers here, see order.e2e-spec.ts. */
const close = (missionId: string): Promise<unknown> =>
	test.db.query(`UPDATE "missions" SET "missionStatus" = 'CANCELLED' WHERE "id" = $1`, [missionId]);

const codesOf = (answers: GraphqlAnswer[]): string[] => answers.map(({ code }) => code ?? 'ok').toSorted();

beforeAll(async () => {
	test = await startTestApp();
	siteA = await addSite(test, 'E2E-A');
	siteB = await addSite(test, 'E2E-B');
	await addMember(test, 'operator-a', 'OPERATOR', [siteA]);
	await addMember(test, 'manager-a', 'SITE_MANAGER', [siteA]);
	await addMember(test, 'manager-b', 'SITE_MANAGER', [siteB]);
	[operator, manager, foreigner] = await Promise.all(
		['operator-a', 'manager-a', 'manager-b'].map((loginId) => login(test, loginId)),
	);
});

afterAll(async () => {
	for (const socket of sockets) socket.disconnect();
	await test?.app.close();
});

it('creates, assigns and cancels a mission, and frees the robot again', async () => {
	const robotId = await addRobot(siteA);
	const input = { siteId: siteA, pickup: 'A1', dropoff: 'A3' };
	const created = (await graphql(test, CREATE, operator, input)).data.createMission;
	expect(created).toMatchObject({ ...input, missionStatus: 'PENDING', robotId: null, version: 1 });

	const assigned = (await assign(created.id, robotId)).data.assignMission;
	expect(assigned).toMatchObject({ id: created.id, missionStatus: 'ASSIGNED', robotId, version: 2 });
	expect((await graphql(test, GET, operator, { siteId: siteA })).data.getMissions).toContainEqual(assigned);

	const next = await createMission();
	expect((await assign(next, robotId)).code).toBe('ROBOT_BUSY');
	expect((await cancel(created.id)).data.cancelMission).toMatchObject({ missionStatus: 'CANCELLING', version: 3 });
	expect((await assign(next, robotId)).code).toBe('ROBOT_BUSY'); // until the robot says that it has stopped
	await close(created.id);
	expect((await assign(next, robotId)).code).toBeUndefined();

	const open = (await graphql(test, GET, operator, { siteId: siteA })).data.getMissions;
	expect(open.map(({ id }: { id: string }) => id)).not.toContain(created.id);
	expect((await cancel(created.id)).code).toBe('MISSION_CLOSED');
	expect((await assign(created.id, await addRobot(siteA))).code).toBe('MISSION_NOT_PENDING');
});

it('gives one mission to only one of ten robots that are chosen at the same moment', async () => {
	const robots = await Promise.all(Array.from({ length: 10 }, () => addRobot(siteA)));
	for (let round = 0; round < 5; round++) {
		const missionId = await createMission();
		const answers = await Promise.all(robots.map((robotId) => assign(missionId, robotId)));
		expect(codesOf(answers)).toEqual([...Array(9).fill('MISSION_NOT_PENDING'), 'ok']);
		await close(missionId);
	}
});

it('gives one robot only one of ten missions that are assigned at the same moment', async () => {
	const robotId = await addRobot(siteA);
	for (let round = 0; round < 5; round++) {
		const missions = await Promise.all(Array.from({ length: 10 }, createMission));
		const answers = await Promise.all(missions.map((missionId) => assign(missionId, robotId)));
		expect(codesOf(answers)).toEqual([...Array(9).fill('ROBOT_BUSY'), 'ok']);
		await Promise.all(missions.map(close));
	}
});

it('never leaves a cancelled mission with a robot at work', async () => {
	const robotId = await addRobot(siteA);
	for (let round = 0; round < 10; round++) {
		const missionId = await createMission();
		const [assigned, cancelled] = await Promise.all([assign(missionId, robotId), cancel(missionId)]);
		// Cancelled at once only when no robot got the order. Otherwise the robot has to stop first.
		expect(cancelled.data.cancelMission).toMatchObject(
			assigned.code ? { missionStatus: 'CANCELLED', robotId: null } : { missionStatus: 'CANCELLING', robotId },
		);
		expect([undefined, 'MISSION_NOT_PENDING']).toContain(assigned.code);
		await close(missionId);
	}
});

it('refuses robots that are lost, foreign or unknown, and stations that are not on the map', async () => {
	const missionId = await createMission();
	const lost = await addRobot(siteA, 'CONNECTION_BROKEN');
	for (const robotId of [lost, await addRobot(siteB), randomUUID()]) {
		expect((await assign(missionId, robotId)).code).toBe('ROBOT_UNAVAILABLE');
	}
	for (const [pickup, dropoff] of [
		['A1', 'A1'],
		['A1', 'Z9'],
		['Z9', 'A1'],
	]) {
		const { code } = await graphql(test, CREATE, operator, { siteId: siteA, pickup, dropoff });
		expect(code).toBe('UNKNOWN_STATION');
	}
});

it('lets only managers cancel, and nobody touch the missions of another site', async () => {
	const missionId = await createMission();
	const robotId = await addRobot(siteA);
	expect((await cancel(missionId, operator)).code).toBe('FORBIDDEN');

	const input = { siteId: siteA, pickup: 'A1', dropoff: 'A2' };
	const answers = await Promise.all([
		graphql(test, GET, foreigner, { siteId: siteA }),
		graphql(test, CREATE, foreigner, input),
		assign(missionId, robotId, foreigner),
		cancel(missionId, foreigner),
		cancel(randomUUID()),
	]);
	expect(codesOf(answers)).toEqual(Array(5).fill('FORBIDDEN'));
	expect((await graphql(test, CREATE, '', input)).code).toBe('UNAUTHENTICATED');
	const { data } = await graphql(test, GET, operator, { siteId: siteA });
	expect(data.getMissions).toContainEqual(expect.objectContaining({ id: missionId, missionStatus: 'PENDING' }));
});

it('sends every change live, to the browsers of the site only', async () => {
	const watch = async (cookie: string, siteId: string) => {
		const received: { id: string; missionStatus: string; version: number }[] = [];
		const socket = io(test.url, { transports: ['websocket'], extraHeaders: { cookie } });
		sockets.push(socket);
		socket.on('missionUpdated', (mission) => received.push(mission));
		expect(await socket.timeout(5000).emitWithAck('joinSite', siteId)).toEqual({ ok: true });
		return received;
	};
	const [atA, atB] = await Promise.all([watch(operator, siteA), watch(foreigner, siteB)]);
	const missionId = await createMission();
	await assign(missionId, await addRobot(siteA));
	await cancel(missionId);

	await vi.waitFor(() => expect(atA).toHaveLength(3));
	expect(atA.map(({ id, missionStatus, version }) => [id, missionStatus, version])).toEqual([
		[missionId, 'PENDING', 1],
		[missionId, 'ASSIGNED', 2],
		[missionId, 'CANCELLING', 3],
	]);
	expect(atB).toEqual([]);
});

it('refuses a new mission when 200 are waiting at the site', async () => {
	const input = { siteId: siteB, pickup: 'A1', dropoff: 'A2' };
	await test.db.query(
		`INSERT INTO "missions" ("siteId", "pickup", "dropoff", "version") SELECT $1, 'A1', 'A2', 1 FROM generate_series(1, 200)`,
		[siteB],
	);
	expect((await graphql(test, CREATE, foreigner, input)).code).toBe('TOO_MANY_WAITING');
	const [waiting] = (await graphql(test, GET, foreigner, { siteId: siteB })).data.getMissions;
	await cancel(waiting.id, foreigner);
	expect((await graphql(test, CREATE, foreigner, input)).code).toBeUndefined();
});
