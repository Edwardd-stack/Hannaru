import { expect, test } from '@playwright/test';

test('a visitor looks around with the demo account and follows a mission live', async ({ page }) => {
	const refused: string[] = [];
	page.on('console', (message) => {
		if (message.text().includes('Content Security Policy')) refused.push(message.text());
	});

	await page.goto('/');
	await page.getByRole('button', { name: '데모 계정으로 둘러보기' }).click();
	await expect(page.getByRole('status')).toHaveText('실시간');
	await expect(page.getByText('10대 중 10대 온라인')).toBeVisible();

	await page.getByLabel('출발').selectOption('A1');
	await page.getByLabel('도착').selectOption('A2');
	await page.getByRole('button', { name: '임무 만들기' }).click();
	// The newest one, because other visitors may have made the same.
	const mission = page.locator('.mission-panel li', { hasText: 'A1 → A2' }).filter({ hasText: '배정' }).last();
	const robot = mission.getByLabel('로봇');
	await robot.selectOption({ index: 1 });
	await mission.getByRole('button', { name: '배정' }).click();
	await expect(page.locator('.mission-panel li', { hasText: '수행 중' }).last()).toBeVisible();
	expect(refused).toEqual([]);
});
