import { execFileSync } from 'node:child_process';

const run = (command: string, args: string[], env = {}): void => {
	execFileSync(command, args, { cwd: '..', env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
};

/** Playwright runs this when the API is up, so the tables exist. The function it returns runs after the tests. */
export default () => {
	run('npm', ['--prefix', 'backend', 'run', 'seed']);
	const simulator = ['compose', '--progress', 'quiet', '--profile', 'sim'];
	// New robots, all at their starts, and faster than in the demo.
	run('docker', [...simulator, 'up', '-d', '--build', '--force-recreate', 'robot-simulator'], {
		SIM_SPEED: process.env.SIM_SPEED ?? '8',
	});
	return () => run('docker', [...simulator, 'rm', '--stop', '--force', 'robot-simulator']);
};
