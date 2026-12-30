import { defineConfig } from '@playwright/test';

process.loadEnvFile('../.env.production');

/** A visit to a running docker-compose.prod.yml: npx playwright test --config playwright.production.config.ts */
export default defineConfig({
	testDir: 'e2e-production',
	timeout: 60_000,
	expect: { timeout: 20_000 },
	reporter: 'list',
	use: {
		baseURL: `https://${process.env.SITE_ADDRESS}`,
		channel: 'chrome',
		locale: 'ko-KR',
		// Only on localhost Caddy signs the certificate itself.
		ignoreHTTPSErrors: process.env.SITE_ADDRESS === 'localhost',
		trace: 'retain-on-failure',
	},
});
