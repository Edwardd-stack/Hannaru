import { defineConfig } from '@playwright/test';
import base from './playwright.config';

process.env.SIM_SPEED = '6'; // m/s, three times the normal speed. The video says so.

/** Records `docs/images/demo.mp4` with the same programs, database and robots as the browser test. Needs ffmpeg. */
export default defineConfig({
	...base,
	testDir: 'demo',
	timeout: 240_000,
	use: {
		...base.use,
		trace: 'off',
		// Chrome films a real window of 1440 x 744 in 1920 x 992 pixels. With a viewport it would film 1440 x 744.
		viewport: null,
		launchOptions: { args: ['--force-device-scale-factor=1.3333', '--window-size=1440,831'] },
	},
});
