import { randomUUID } from 'node:crypto';
import { addMember, addSite, graphql, type GraphqlAnswer, login, startTestApp, type TestApp } from './test-app.js';

const HISTORY = `query ($input: MissionHistoryInquiry!) { getMissionHistory(input: $input) {
	id missionStatus robotId events { missionStatus createdAt }
} }`;

let test: TestApp;
let siteId: string;
let robotId: string;
let otherRobotId: string;
let operator: string;
let foreigner: string;

const history = (input: object = {}, cookie = operator): Promise<GraphqlAnswer> =>
	graphql(test, HISTORY, cookie, { siteId, ...input });

const idsOf = async (input?: object): Promise<string[]> =>
	(await history(input)).data.getMissionHistory.map(({ id }: { id: string }) => id);

/** A mission in the state that the other tests reach through the API. */
const addMission = async (
	missionStatus: string,
	createdAt: string,
	robot: string | null = robotId,
): Promise<string> => {
	const [{ id }] = await test.db.query(
		`INSERT INTO "missions" ("siteId", "pickup", "dropoff", "missionStatus", "robotId", "createdAt", "version")
		 VALUES ($1, 'A1', 'A2', $2, $3, $4, 1) RETURNING "id"`,
		[siteId, missionStatus, robot, createdAt],
	);
	return id;
};

beforeAll(async () => {
	test = await startTestApp();
	siteId = await addSite(test, 'E2E-A');
	const otherSite = await addSite(test, 'E2E-B');
	await addMember(test, 'operator-a', 'OPERATOR', [siteId]);
	await addMember(test, 'manager-b', 'SITE_MANAGER', [otherSite]);
	[operator, foreigner] = await Promise.all(['operator-a', 'manager-b'].map((loginId) => login(test, loginId)));
	const robots = await test.db.query(
		`INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "version")
		 VALUES ($1, 'e2e', 'e2e', $2, 1), ($1, 'e2e', 'e2e', $3, 1) RETURNING "id"`,
		[siteId, randomUUID(), randomUUID()],
	);
	[robotId, otherRobotId] = robots.map(({ id }: { id: string }) => id);
});

afterAll(() => test?.app.close());

it('finds closed missions by status, robot and time, newest first', async () => {
	const completed = await addMission('COMPLETED', '2026-01-01T10:00:00Z');
	const failed = await addMission('FAILED', '2026-01-02T00:00:00Z', otherRobotId);
	const cancelled = await addMission('CANCELLED', '2026-01-03T10:00:00Z', null);
	await addMission('PENDING', '2026-01-02T10:00:00Z', null);
	await addMission('ACCEPTED', '2026-01-02T11:00:00Z');

	expect(await idsOf()).toEqual([cancelled, failed, completed]);
	expect(await idsOf({ missionStatus: 'FAILED' })).toEqual([failed]);
	expect(await idsOf({ robotId })).toEqual([completed]);
	// The start belongs to the period, the end does not.
	expect(await idsOf({ from: '2026-01-02T00:00:00Z', to: '2026-01-03T00:00:00Z' })).toEqual([failed]);
	expect(await idsOf({ from: '2026-01-01T00:00:00Z', to: '2026-01-02T00:00:00Z' })).toEqual([completed]);
	expect(await idsOf({ missionStatus: 'FAILED', robotId })).toEqual([]);
});

it('shows the history to the members of the site only, and refuses senseless questions', async () => {
	expect((await history({}, foreigner)).code).toBe('FORBIDDEN');
	expect((await history({}, '')).code).toBe('UNAUTHENTICATED');
	expect((await history({ missionStatus: 'PENDING' })).code).toBe('BAD_REQUEST');
	expect((await history({ from: 'yesterday' })).code).toBeTruthy();
	expect((await history({ before: 'x' })).code).toBe('BAD_REQUEST');
});

it('returns pages without gaps or repeats, also for missions of the same moment', async () => {
	const moment = '2025-06-01T00:00:00Z';
	const added = await Promise.all(Array.from({ length: 60 }, () => addMission('COMPLETED', moment)));
	const period = { from: '2025-01-01T00:00:00Z', to: '2026-01-01T00:00:00Z' };
	const first = await idsOf(period);
	const second = await idsOf({ ...period, before: first.at(-1) });
	expect(first).toHaveLength(50);
	expect([...first, ...second].toSorted()).toEqual(added.toSorted());
});

// The last test, because it forgets the recorded changes.
it('gives missions from before the history the two times that are known, and no others', async () => {
	const createdAt = '2024-01-01T10:00:00.000Z';
	const assignedAt = '2024-01-01T10:05:00.000Z';
	const id = await addMission('COMPLETED', createdAt);
	await test.db.query(`UPDATE "missions" SET "assignedAt" = $2 WHERE "id" = $1`, [id, assignedAt]);
	await test.db.undoLastMigration();
	await test.db.runMigrations();
	const { data } = await history({ to: '2025-01-01T00:00:00Z' });
	expect(data.getMissionHistory).toMatchObject([
		{
			id,
			missionStatus: 'COMPLETED',
			events: [
				{ missionStatus: 'PENDING', createdAt },
				{ missionStatus: 'ASSIGNED', createdAt: assignedAt },
			],
		},
	]);
});
