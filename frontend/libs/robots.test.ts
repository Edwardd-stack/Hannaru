import { expect, it } from 'vitest';
import { RobotConnection } from './enums/robot.enum';
import { mergeSnapshot } from './robots';
import type { Robot } from './types/robot/robot';

const robot = (id: string, version: number, connection = RobotConnection.ONLINE): Robot => ({
	id,
	siteId: 'site',
	robotName: id,
	manufacturer: 'hannaru',
	serialNumber: id,
	connection,
	x: 0,
	y: 0,
	theta: 0,
	battery: 50,
	charging: false,
	driving: true,
	stateAt: '2026-01-01T00:00:00.000Z',
	version,
});

it('keeps a live change that is newer than the answer of the API', () => {
	const live = { a: robot('a', 3, RobotConnection.CONNECTION_BROKEN) };
	expect(mergeSnapshot(live, [robot('a', 2)]).a.connection).toBe(RobotConnection.CONNECTION_BROKEN);
});

it('takes the answer of the API when it is newer', () => {
	expect(mergeSnapshot({ a: robot('a', 2) }, [robot('a', 5)]).a.version).toBe(5);
});

it('drops robots that left the site', () => {
	expect(Object.keys(mergeSnapshot({ gone: robot('gone', 1) }, [robot('new', 1)]))).toEqual(['new']);
});
