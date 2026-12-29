import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import pg from 'pg';
import { DataSource } from 'typeorm';

// One database per worker, so that the test files can run at the same time.
const TEST_DB = `hannaru_test_${process.env.VITEST_POOL_ID}`;

export interface TestApp {
	app: INestApplication;
	url: string;
	db: DataSource;
}

/** Starts the real API on a free port with an empty test database. The development database is never touched. */
export const startTestApp = async (): Promise<TestApp> => {
	process.loadEnvFile('../.env');
	const { POSTGRES_HOST: host, POSTGRES_PORT, POSTGRES_USER: user, POSTGRES_PASSWORD: password } = process.env;
	const admin = new pg.Client({ host, port: Number(POSTGRES_PORT), user, password, database: 'postgres' });
	await admin.connect();
	await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`);
	await admin.query(`CREATE DATABASE ${TEST_DB}`);
	await admin.end();
	process.env.POSTGRES_DB = TEST_DB;

	// Imported only now, because the modules read the environment while they load.
	const { AppModule } = await import('../src/app.module.js');
	const { setupApp } = await import('../src/app.setup.js');
	const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
	const app = module.createNestApplication();
	setupApp(app);
	await app.listen(0, '127.0.0.1');

	const { MqttConnection } = await import('../src/mqtt/mqtt.connection.js');
	await vi.waitFor(() => expect(app.get(MqttConnection).isConnected).toBe(true), { timeout: 10_000 });

	const db = app.get(DataSource);
	await db.query(readFileSync('apps/hannaru-api/src/database/seed.sql', 'utf8'));
	const { port } = app.getHttpServer().address() as AddressInfo;
	return { app, url: `http://127.0.0.1:${port}`, db };
};

export const PASSWORD = 'only-for-tests';

/** The stacks of every test site. */
export const STATIONS = ['A1', 'A2', 'A3'];

/** One straight road: start (6, 4), then a station every 10 m. */
export const ROAD_MAP = {
	nodes: ['start', ...STATIONS].map((id, index) => ({ id, x: 6 + index * 10, y: 4 })),
	roads: [
		['start', 'A1'],
		['A1', 'A2'],
		['A2', 'A3'],
	],
};

export const addSite = async ({ db }: TestApp, code: string): Promise<string> => {
	const [{ id }] = await db.query(
		`INSERT INTO "sites" ("siteCode", "siteNameKo", "siteNameEn", "mapWidth", "mapHeight", "mapAreas", "roadMap")
		 VALUES ($1, $1, $1, 120, 60, $2, $3) RETURNING "id"`,
		[
			code,
			JSON.stringify(STATIONS.map((label) => ({ type: 'STACK', label, x: 0, y: 0, width: 9, height: 9 }))),
			JSON.stringify(ROAD_MAP),
		],
	);
	return id;
};

export const addMember = async (
	{ db }: TestApp,
	loginId: string,
	memberRole: string,
	siteIds: string[],
): Promise<string> => {
	const [{ id }] = await db.query(
		`INSERT INTO "members" ("loginId", "memberPassword", "memberName", "memberRole")
		 VALUES ($1, $2, $1, $3) RETURNING "id"`,
		[loginId, await hash(PASSWORD, 10), memberRole],
	);
	for (const siteId of siteIds) await db.query(`INSERT INTO "site_members" VALUES ($1, $2)`, [siteId, id]);
	return id;
};

export interface GraphqlAnswer {
	data: any;
	/** The code of the first error, for example UNAUTHENTICATED. */
	code: string | undefined;
	setCookie: string | null;
}

export const graphql = async (
	{ url }: TestApp,
	query: string,
	cookie = '',
	input?: unknown,
): Promise<GraphqlAnswer> => {
	const response = await fetch(`${url}/graphql`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', cookie },
		body: JSON.stringify({ query, variables: { input } }),
	});
	const { data, errors } = (await response.json()) as { data: any; errors?: { extensions: { code: string } }[] };
	return { data, code: errors?.[0].extensions.code, setCookie: response.headers.get('set-cookie') };
};

export const LOGIN = `mutation ($input: LoginInput!) { login(input: $input) { loginId memberRole } }`;

/** Logs in and returns the cookie, as the browser would send it back. */
export const login = async (test: TestApp, loginId: string): Promise<string> => {
	const { setCookie } = await graphql(test, LOGIN, '', { loginId, memberPassword: PASSWORD });
	return setCookie!.split(';')[0];
};
