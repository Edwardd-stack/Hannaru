import { expect, type Page, test } from '@playwright/test';

const login = async (page: Page, loginId: string, password: string): Promise<void> => {
	await page.getByLabel('아이디').fill(loginId);
	await page.getByLabel('비밀번호').fill(password);
	await page.getByRole('button', { name: '로그인' }).click();
};

test('refuses a wrong password and shows nothing without a login', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL('/login');
	await login(page, 'operator', 'wrong-password');
	await expect(page.getByText('아이디 또는 비밀번호가 올바르지 않습니다.')).toBeVisible();
	await page.goto('/history');
	await expect(page).toHaveURL('/login');
});

test('an operator logs in, gives a robot a mission and follows it until it is completed', async ({ page }) => {
	await page.goto('/login');
	await login(page, 'operator', process.env.DEMO_PASSWORD!);
	await expect(page.getByRole('status')).toHaveText('실시간');
	await expect(page.getByText('10대 중 10대 온라인')).toBeVisible();

	const marker = page.locator('.robot', { hasText: 'HNR-001' });
	const start = await marker.getAttribute('style');

	await page.getByLabel('출발').selectOption('A1');
	await page.getByLabel('도착').selectOption('A2');
	await page.getByRole('button', { name: '임무 만들기' }).click();
	const mission = page.locator('.mission-panel li', { hasText: 'A1 → A2' });
	await mission.getByLabel('로봇').selectOption('한나루 1호');
	await mission.getByRole('button', { name: '배정' }).click();

	await expect(mission).toContainText('수행 중');
	await expect(marker).not.toHaveAttribute('style', start!);
	await expect(mission).toContainText('완료', { timeout: 30_000 });
	const robot = page.locator('.robot-panel li', { hasText: '한나루 1호' }).first();
	await robot.getByText('한나루 1호').click();
	await expect(robot).toContainText('60.0, 4.0 m'); // the stop of A2

	await page.getByRole('link', { name: '임무 이력' }).click();
	const record = page.getByRole('row', { name: 'A1 → A2' });
	await expect(record).toContainText('한나루 1호');
	await expect(record.getByRole('listitem')).toHaveText([/대기$/, /로봇 응답 대기$/, /수행 중$/, /완료$/]);

	await page.getByRole('button', { name: '로그아웃' }).click();
	await expect(page).toHaveURL('/login');
});
