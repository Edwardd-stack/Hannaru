import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		globals: true,
		include: ['apps/**/*.e2e-spec.ts'],
		testTimeout: 20_000,
		hookTimeout: 60_000,
	},
});
