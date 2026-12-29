import { expect, it } from 'vitest';
import { rectangle, towerOver, turned, WIDE } from './tower';

const tower = towerOver({ mapWidth: 120, mapHeight: 60 }, WIDE);

it('keeps left, right, near and far as they are on the site', () => {
	const [left, near] = tower.place([20, 10]);
	const [right] = tower.place([100, 10]);
	const [, far] = tower.place([20, 50]);
	expect(left).toBe(-right);
	expect(far).toBeLessThan(near);
});

it('draws the same distance smaller when it is farther away', () => {
	const widthAt = (y: number) => tower.place([100, y])[0] - tower.place([20, y])[0];
	expect(widthAt(50)).toBeLessThan(widthAt(10));
});

it('shows only the sides that face the tower', () => {
	const sidesAt = (x: number) => tower.solid(rectangle(x, 20, 10, 5), 0, 3).sides.map(({ isFront }) => isFront);
	expect(sidesAt(10)).toEqual([true, false]); // the front and the side towards the middle
	expect(sidesAt(55)).toEqual([true]);
	expect(sidesAt(100)).toEqual([true, false]);
});

it('turns counter-clockwise, as the robot reports its heading', () => {
	const [[x, y]] = turned([10, 5], Math.PI / 2, [[2, 0]]);
	expect(x).toBeCloseTo(10);
	expect(y).toBeCloseTo(7);
});
