import { defineConfig } from '@playwright/test';

process.loadEnvFile('../.env');
// A database of its own, new for every run. The seed in e2e/setup.ts gets the same variable.
process.env.POSTGRES_DB = 'hannaru_browser';
const NEW_DATABASE = `docker compose exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force ${process.env.POSTGRES_DB} && createdb -U "$POSTGRES_USER" ${process.env.POSTGRES_DB}'`;

/** The built API and the built web page in a real browser. `npm run test:browser` builds both first. */
export default defineConfig({
	testDir: 'e2e',
	globalSetup: './e2e/setup.ts',
	workers: 1, // The tests share the robots.
	timeout: 60_000,
	expect: { timeout: 10_000 },
	forbidOnly: !!process.env.CI,
	reporter: 'list',
	use: {
		baseURL: 'http://localhost:3000',
		// The installed Google Chrome, also on GitHub's machines, so nothing has to be downloaded.
		channel: 'chrome',
		locale: 'ko-KR',
		trace: 'retain-on-failure',
	},
	// Never the development servers: those use the development database.
	webServer: [
		{
			command: `${NEW_DATABASE} && exec node dist/apps/hannaru-api/main`,
			cwd: '../backend',
			url: 'http://localhost:3007/graphql',
			reuseExistingServer: false,
		},
		{ command: 'npm start', url: 'http://localhost:3000/login', reuseExistingServer: false },
	],
});
