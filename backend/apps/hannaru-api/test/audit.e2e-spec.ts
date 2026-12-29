import { randomUUID } from 'node:crypto';
import { getRepositoryToken } from '@nestjs/typeorm';
import { addMember, addSite, graphql, type GraphqlAnswer, login, startTestApp, type TestApp } from './test-app.js';

const LOGS = `query ($input: AuditLogsInquiry!) { getAuditLogs(input: $input) {
	id command result createdAt member { loginId } mission { id missionStatus }
	input { missionId robotId alarmId pickup dropoff }
} }`;
const CREATE = `mutation ($input: MissionInput!) { createMission(input: $input) { id } }`;
const ASSIGN = `mutation ($input: AssignMissionInput!) { assignMission(input: $input) { id } }`;
const CANCEL = `mutation ($input: CancelMissionInput!) { cancelMission(input: $input) { id } }`;

let test: TestApp;
let siteId: string;
let operator: string;
let manager: string;
let foreigner: string;

const create = (cookie = operator, pickup = 'A1'): Promise<GraphqlAnswer> =>
	graphql(test, CREATE, cookie, { siteId, pickup, dropoff: 'A2' });

const logs = async (before?: string): Promise<any[]> =>
	(await graphql(test, LOGS, manager, { siteId, before })).data.getAuditLogs;

/** The very repository that the API writes the log with. */
const auditRepository = async () => {
	const { AuditLogEntity } = await import('../src/schemas/AuditLog.entity.js');
	return test.app.get(getRepositoryToken(AuditLogEntity), { strict: false });
};

beforeAll(async () => {
	test = await startTestApp();
	siteId = await addSite(test, 'E2E-A');
	const otherSite = await addSite(test, 'E2E-B');
	await addMember(test, 'operator-a', 'OPERATOR', [siteId]);
	await addMember(test, 'manager-a', 'SITE_MANAGER', [siteId]);
	await addMember(test, 'manager-b', 'SITE_MANAGER', [otherSite]);
	[operator, manager, foreigner] = await Promise.all(
		['operator-a', 'manager-a', 'manager-b'].map((loginId) => login(test, loginId)),
	);
});

afterEach(() => vi.restoreAllMocks());
afterAll(() => test?.app.close());

it('records who gave which command and what came of it, also when it was refused', async () => {
	const { id } = (await create()).data.createMission;
	const robotId = randomUUID();
	await create(operator, 'A2'); // to the same station
	await graphql(test, ASSIGN, operator, { missionId: id, robotId });
	await graphql(test, CANCEL, operator, { missionId: id }); // operators may not cancel
	await graphql(test, CANCEL, foreigner, { missionId: id }); // a manager of another site
	await graphql(test, CANCEL, manager, { missionId: id });
	await graphql(test, CANCEL, manager, { missionId: id }); // already closed

	const mission = { id, missionStatus: 'CANCELLED' };
	const by = (loginId: string) => ({ member: { loginId } });
	expect((await logs()).toReversed()).toMatchObject([
		{ ...by('operator-a'), command: 'createMission', result: 'OK', mission, input: { pickup: 'A1', dropoff: 'A2' } },
		{
			...by('operator-a'),
			command: 'createMission',
			result: 'UNKNOWN_STATION',
			mission: null,
			input: { pickup: 'A2' },
		},
		{ ...by('operator-a'), command: 'assignMission', result: 'ROBOT_UNAVAILABLE', mission, input: { robotId } },
		{ ...by('operator-a'), command: 'cancelMission', result: 'FORBIDDEN', mission },
		{ ...by('manager-b'), command: 'cancelMission', result: 'FORBIDDEN', mission },
		{ ...by('manager-a'), command: 'cancelMission', result: 'OK', mission },
		{ ...by('manager-a'), command: 'cancelMission', result: 'MISSION_CLOSED', mission },
	]);
});

it('records commands about things that do not exist, but no logins and no strangers', async () => {
	const count = async () => (await auditRepository()).count();
	const before = await count();
	await login(test, 'operator-a');
	expect((await create('')).code).toBe('UNAUTHENTICATED');
	expect(await count()).toBe(before);

	const unknown = randomUUID();
	expect((await graphql(test, CANCEL, manager, { missionId: unknown })).code).toBe('FORBIDDEN');
	expect((await graphql(test, CANCEL, manager, { missionId: 'x'.repeat(500) })).code).toBe('BAD_REQUEST');
	const rows = await test.db.query(
		`SELECT "result", "siteId", "missionId", "input" FROM "audit_logs" ORDER BY "id" DESC LIMIT 2`,
	);
	const nowhere = { siteId: null, missionId: null };
	expect(rows).toEqual([
		{ ...nowhere, result: 'BAD_REQUEST', input: { missionId: 'x'.repeat(50) } },
		{ ...nowhere, result: 'FORBIDDEN', input: { missionId: unknown } },
	]);
});

it('shows the log to the managers of the site only', async () => {
	expect((await graphql(test, LOGS, operator, { siteId })).code).toBe('FORBIDDEN');
	expect((await graphql(test, LOGS, foreigner, { siteId })).code).toBe('FORBIDDEN');
	expect((await graphql(test, LOGS, '', { siteId })).code).toBe('UNAUTHENTICATED');
	expect((await graphql(test, LOGS, manager, { siteId, before: '1 OR 1=1' })).code).toBe('BAD_REQUEST');
});

it('does not run a command that it cannot record', async () => {
	const missions = async () => (await test.db.query(`SELECT count(*)::int AS "count" FROM "missions"`))[0].count;
	const before = await missions();
	vi.spyOn(await auditRepository(), 'insert').mockRejectedValue(new Error('disk full'));
	expect((await create()).code).toBe('INTERNAL_SERVER_ERROR');
	expect(await missions()).toBe(before);
});

it('leaves the result open when it could not be recorded, and the answer as it was', async () => {
	vi.spyOn(await auditRepository(), 'update').mockRejectedValue(new Error('connection lost'));
	expect((await create()).data.createMission.id).toBeTruthy();
	expect((await logs())[0]).toMatchObject({ command: 'createMission', result: null });
});

it('keeps finished records from being changed or deleted', async () => {
	await create();
	const [{ id }] = await logs();
	const kept = /cannot be changed or deleted/;
	await expect(test.db.query(`UPDATE "audit_logs" SET "result" = 'x' WHERE "id" = $1`, [id])).rejects.toThrow(kept);
	await expect(test.db.query(`DELETE FROM "audit_logs" WHERE "id" = $1`, [id])).rejects.toThrow(kept);
});

it('returns the log in pages, without gaps or repeats, also for commands of the same moment', async () => {
	await Promise.all(Array.from({ length: 60 }, () => create()));
	const all = await test.db.query(`SELECT "id" FROM "audit_logs" WHERE "siteId" = $1 ORDER BY "id" DESC`, [siteId]);
	const first = await logs();
	const second = await logs(first.at(-1).id);
	expect(first).toHaveLength(50);
	expect([...first, ...second].map(({ id }) => id)).toEqual(all.map(({ id }: { id: string }) => id));
});
