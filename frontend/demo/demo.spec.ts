import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, type Locator, test } from '@playwright/test';
import { makePreview, Recorder } from './recorder';

const IMAGES = '../docs/images';
const TITLE_SECONDS = 5;

const simulator = (command: 'pause' | 'unpause') =>
	promisify(execFile)('docker', ['compose', '--profile', 'sim', command, 'robot-simulator'], { cwd: '..' });

test('records the demo', async ({ page }, testInfo) => {
	const recorder = await Recorder.start(page, testInfo.outputPath('film'));
	const title = await recorder.card(
		'title',
		'<h1>한나루</h1><p>여러 제조사의 항만·물류 로봇을 한 화면에서 관제하는 플랫폼</p><small>모든 로봇과 야드는 시뮬레이션입니다</small>',
	);
	const ending = await recorder.card(
		'ending',
		'<h1>한나루</h1><p>NestJS · GraphQL · PostgreSQL · MQTT (VDA 5050) · Socket.IO · Next.js · Python</p><p>github.com/Edwardd-stack/Hannaru</p><small>시뮬레이션 · 로봇 속도 6 m/s로 촬영</small>',
	);

	const missionOf = (way: string): Locator => page.locator('.mission-panel li', { hasText: way });
	const create = async (pickup: string, dropoff: string): Promise<Locator> => {
		await recorder.select(page.getByLabel('출발'), pickup);
		await recorder.select(page.getByLabel('도착'), dropoff);
		await recorder.click(page.getByRole('button', { name: '임무 만들기' }));
		const mission = missionOf(`${pickup} → ${dropoff}`);
		await expect(mission).toBeVisible();
		return mission;
	};
	const assign = async (mission: Locator, robot: string): Promise<void> => {
		await recorder.select(mission.getByLabel('로봇'), robot);
		await recorder.click(mission.getByRole('button', { name: '배정' }));
	};

	await page.goto('/login');
	await expect(page.getByLabel('아이디')).toBeVisible();
	await recorder.film();
	await recorder.say('현장 관리자로 로그인합니다. 권한이 있는 현장만 볼 수 있습니다.', 1.5);
	await recorder.type(page.getByLabel('아이디'), 'manager');
	await recorder.type(page.getByLabel('비밀번호'), process.env.DEMO_PASSWORD!);
	await recorder.click(page.getByRole('button', { name: '로그인' }));
	await expect(page.getByText('10대 중 10대 온라인')).toBeVisible();
	await recorder.say('로봇 10대가 MQTT(VDA 5050)로 보고한 위치가 지도에 실시간으로 보입니다.', 4);

	await recorder.say('임무를 만들고 로봇을 배정하면, 로봇에 VDA 5050 주문이 전송됩니다.');
	const first = await create('A1', 'B3');
	await assign(first, '한나루 1호');
	await expect(first).toContainText('수행 중');
	const accepted = recorder.now;
	await recorder.say('로봇이 주문을 수락했다고 직접 보고해야 "수행 중"으로 바뀝니다.', 3);
	await assign(await create('A3', 'B2'), '한나루 3호');
	await assign(await create('B1', 'A2'), '한나루 10호');
	await recorder.say('여러 로봇이 동시에 화물을 옮깁니다. 같은 로봇에 임무가 두 번 배정되지 않도록 DB가 보장합니다.');
	await expect(first).toContainText('완료', { timeout: 60_000 });
	await recorder.say('완료도 로봇의 보고로만 확정됩니다.', 3);
	const loginToCompleted = recorder.now;
	await expect(missionOf('A3 → B2')).toContainText('완료', { timeout: 60_000 });
	await expect(missionOf('B1 → A2')).toContainText('완료', { timeout: 60_000 });

	await recorder.say('장애 재현: 시뮬레이터를 일시 정지해 응답하지 않는 로봇에 임무를 배정합니다.', 1);
	await simulator('pause');
	try {
		await assign(await create('A1', 'A3'), '한나루 2호');
		const alarm = page.getByRole('alert').filter({ hasText: '수락하지 않았습니다' });
		await expect(alarm).toBeVisible({ timeout: 20_000 });
		await recorder.say('10초 안에 수락하지 않으면 임무를 실패로 처리하고 알람을 띄웁니다.', 4);
		await expect(page.getByText('10대 중 0대 온라인')).toBeVisible({ timeout: 30_000 });
		await recorder.say('통신이 끊긴 로봇은 빨간색 "연결 끊김"으로 표시됩니다.', 4);
		await recorder.click(alarm.getByRole('button', { name: '확인' }));
		await expect(alarm).toBeHidden();
	} finally {
		await simulator('unpause');
	}
	await expect(page.getByText('10대 중 10대 온라인')).toBeVisible({ timeout: 30_000 });
	await recorder.say('돌아온 로봇이 이미 실패한 임무를 시작하면, 플랫폼이 자동으로 취소 주문(cancelOrder)을 보냅니다.');
	await expect(page.locator('.robot[data-state="driving"]')).toHaveCount(1);
	await expect(page.locator('.robot[data-state="driving"]')).toHaveCount(0, { timeout: 30_000 });
	await page.waitForTimeout(3500);

	await recorder.click(page.getByRole('link', { name: '임무 이력' }));
	// Empty date fields show their pattern in the language of the computer, not of the page.
	await page.getByLabel('생성일 시작', { exact: true }).fill(new Date().toLocaleDateString('sv'));
	await page.getByLabel('끝', { exact: true }).fill(new Date().toLocaleDateString('sv'));
	await expect(page.getByRole('row', { name: 'A1 → A3' })).toBeVisible();
	await recorder.say('끝난 임무는 모든 상태 변경, 시간, 실패 이유와 함께 남습니다.', 7);
	await recorder.click(page.getByRole('link', { name: '실시간 지도' }));
	await recorder.click(page.getByRole('link', { name: '명령 기록' }));
	await expect(page.getByRole('row', { name: '알람 확인' })).toBeVisible();
	await recorder.say('누가, 언제, 어떤 명령을 내렸고 결과가 어땠는지도 기록됩니다.', 5);

	const length = await recorder.save(`${IMAGES}/demo.mp4`, title, ending);
	await makePreview(`${IMAGES}/demo.mp4`, `${IMAGES}/demo.webp`, TITLE_SECONDS + accepted, 24);
	console.log(`Login to completed mission: ${loginToCompleted.toFixed(0)} s. Film: ${length.toFixed(0)} s.`);
	expect(loginToCompleted).toBeLessThan(120);
});
