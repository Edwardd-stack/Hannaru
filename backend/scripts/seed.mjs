// Fills the development database with the demo site. Start the API once before, so that the tables exist.
import { readFileSync } from 'node:fs';
import pg from 'pg';

process.loadEnvFile('../.env');
const { POSTGRES_HOST, POSTGRES_PORT, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = process.env;

const client = new pg.Client({
	host: POSTGRES_HOST,
	port: Number(POSTGRES_PORT),
	user: POSTGRES_USER,
	password: POSTGRES_PASSWORD,
	database: POSTGRES_DB,
});
await client.connect();
try {
	await client.query(readFileSync('apps/hannaru-api/src/database/seed.sql', 'utf8'));
	console.log('The demo site and robot are ready.');
} finally {
	await client.end();
}
