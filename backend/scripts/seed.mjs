// Fills the database with demo sites and members. Start the API once before, so that the tables exist.
import { existsSync, readFileSync } from 'node:fs';
import { hash } from 'bcryptjs';
import pg from 'pg';

// A container gets its variables from docker compose instead.
if (existsSync('../.env')) process.loadEnvFile('../.env');
const { POSTGRES_HOST, POSTGRES_PORT, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, DEMO_PASSWORD, NODE_ENV } =
	process.env;
if (!DEMO_PASSWORD) throw new Error('Set DEMO_PASSWORD in .env first. See .env.example.');

const MEMBERS = [
	// Sees every site without belonging to one.
	{ loginId: 'admin', memberName: '데모 A', memberRole: 'ADMIN', sites: [] },
	{ loginId: 'manager', memberName: '데모 M', memberRole: 'SITE_MANAGER', sites: ['SIM-A', 'SIM-B'] },
	{ loginId: 'operator', memberName: '데모 O', memberRole: 'OPERATOR', sites: ['SIM-A'] },
]
	// On the public demo everybody knows the password, so there is no administrator with it.
	.filter(({ memberRole }) => NODE_ENV !== 'production' || memberRole !== 'ADMIN');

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
	const memberPassword = await hash(DEMO_PASSWORD, 10);
	for (const { loginId, memberName, memberRole, sites } of MEMBERS) {
		// Running the seed again also brings a changed DEMO_PASSWORD into the database.
		await client.query(
			`INSERT INTO "members" ("loginId", "memberPassword", "memberName", "memberRole") VALUES ($1, $2, $3, $4)
			 ON CONFLICT ("loginId") DO UPDATE SET "memberPassword" = EXCLUDED."memberPassword", "memberName" = EXCLUDED."memberName"`,
			[loginId, memberPassword, memberName, memberRole],
		);
		await client.query(
			`INSERT INTO "site_members" ("siteId", "memberId")
			 SELECT "sites"."id", "members"."id" FROM "sites", "members" WHERE "siteCode" = ANY ($2) AND "loginId" = $1
			 ON CONFLICT DO NOTHING`,
			[loginId, sites],
		);
	}
	console.log(
		`Two demo sites are ready. Log in as ${MEMBERS.map(({ loginId }) => loginId).join(' or ')} with DEMO_PASSWORD.`,
	);
} finally {
	await client.end();
}
