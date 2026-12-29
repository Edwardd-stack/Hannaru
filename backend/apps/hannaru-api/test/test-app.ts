import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { DataSource } from 'typeorm';

const TEST_DB = 'hannaru_test';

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

	const db = app.get(DataSource);
	await db.query(readFileSync('apps/hannaru-api/src/database/seed.sql', 'utf8'));
	const { port } = app.getHttpServer().address() as AddressInfo;
	return { app, url: `http://127.0.0.1:${port}`, db };
};
