import { expect, it } from 'vitest';
import { RobotConnection } from './enums/robot.enum';
import { markOf, stateOf } from './robot';
import type { Robot } from './types/robot/robot';

const robot = (changes: Partial<Robot>): Robot => ({
	id: '1',
	siteId: '1',
	robotName: '한나루 7호',
	manufacturer: 'hannaru',
	serialNumber: 'HNR-007',
	connection: RobotConnection.ONLINE,
	x: 0,
	y: 0,
	theta: 0,
	battery: 50,
	charging: false,
	driving: false,
	stateAt: null,
	version: 1,
	...changes,
});

it('does not show a robot as driving when its connection is lost', () => {
	expect(stateOf(robot({ driving: true }))).toBe('driving');
	expect(stateOf(robot({ driving: true, connection: RobotConnection.CONNECTION_BROKEN }))).toBe('lost');
	expect(stateOf(robot({ driving: true, connection: RobotConnection.OFFLINE }))).toBe('away');
});

it('shortens the serial number for the map', () => {
	expect(markOf(robot({}))).toBe('7');
	expect(markOf(robot({ serialNumber: 'HNR-010' }))).toBe('10');
	expect(markOf(robot({ serialNumber: 'R000' }))).toBe('0');
	expect(markOf(robot({ serialNumber: 'FORK-A' }))).toBe('K-A');
});
