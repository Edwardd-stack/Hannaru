import { JwtService } from '@nestjs/jwt';
import { io, type Socket } from 'socket.io-client';
import { addMember, addSite, graphql, LOGIN, login, PASSWORD, startTestApp, type TestApp } from './test-app.js';

const GET_ME = `{ getMe { loginId } }`;
const GET_SITES = `{ getSites { siteCode } }`;
const GET_ROBOTS = `query ($input: RobotsInquiry!) { getRobots(input: $input) { serialNumber } }`;

let test: TestApp;
let siteA: string;
let siteB: string;
const sockets: Socket[] = [];

const connect = async (cookie: string, headers = {}): Promise<{ socket: Socket; error: string | null }> => {
	const socket = io(test.url, { transports: ['websocket'], reconnection: false, extraHeaders: { cookie, ...headers } });
	sockets.push(socket);
	const error = await new Promise<string | null>((done) => {
		socket.once('connect', () => done(null));
		socket.once('connect_error', ({ message }) => done(message));
	});
	return { socket, error };
};

const join = async (cookie: string, siteId: string): Promise<boolean> => {
	const { socket } = await connect(cookie);
	return (await socket.timeout(5000).emitWithAck('joinSite', siteId)).ok;
};

beforeAll(async () => {
	test = await startTestApp();
	await test.db.query('DELETE FROM "robots"');
	await test.db.query('DELETE FROM "sites"');
	siteA = await addSite(test, 'E2E-A');
	siteB = await addSite(test, 'E2E-B');
	await addMember(test, 'operator-a', 'OPERATOR', [siteA]);
	await addMember(test, 'manager-b', 'SITE_MANAGER', [siteB]);
	await addMember(test, 'admin', 'ADMIN', []);
});

afterAll(async () => {
	for (const socket of sockets) socket.disconnect();
	await test?.app.close();
});

it('logs in with a cookie that page scripts and other sites cannot use, and logs out', async () => {
	const { data, setCookie } = await graphql(test, LOGIN, '', { loginId: 'operator-a', memberPassword: PASSWORD });
	expect(data.login).toEqual({ loginId: 'operator-a', memberRole: 'OPERATOR' });
	expect(setCookie).toMatch(/HttpOnly/);
	expect(setCookie).toMatch(/SameSite=Strict/);
	expect((await graphql(test, GET_ME, setCookie!.split(';')[0])).data.getMe.loginId).toBe('operator-a');

	const { setCookie: cleared } = await graphql(test, 'mutation { logout }');
	expect(cleared).toMatch(/^hannaru_token=;.*Expires=Thu, 01 Jan 1970/);
});

it('gives the same answer for a wrong password, an unknown ID and a blocked member', async () => {
	await addMember(test, 'blocked', 'ADMIN', []);
	await test.db.query(`UPDATE "members" SET "memberStatus" = 'BLOCKED' WHERE "loginId" = 'blocked'`);
	for (const input of [
		{ loginId: 'operator-a', memberPassword: 'wrong' },
		{ loginId: 'nobody', memberPassword: PASSWORD },
		{ loginId: 'blocked', memberPassword: PASSWORD },
	]) {
		expect(await graphql(test, LOGIN, '', input)).toMatchObject({ code: 'UNAUTHENTICATED', setCookie: null });
	}
});

it('is closed without a valid login, over GraphQL and Socket.IO', async () => {
	const { sub } = test.app.get(JwtService).decode((await login(test, 'admin')).split('=')[1]);
	const forged = await new JwtService({ secret: 'x'.repeat(32) }).signAsync({ sub });
	const expired = await test.app.get(JwtService).signAsync({ sub }, { expiresIn: -1 });

	for (const token of ['', 'nonsense', forged, expired]) {
		const cookie = `hannaru_token=${token}`;
		for (const query of [GET_ME, GET_SITES]) {
			expect(await graphql(test, query, cookie)).toMatchObject({ data: null, code: 'UNAUTHENTICATED' });
		}
		expect((await graphql(test, GET_ROBOTS, cookie, { siteId: siteA })).code).toBe('UNAUTHENTICATED');
		expect((await connect(cookie)).error).toBe('UNAUTHENTICATED');
	}
});

it('shows a member only the sites they belong to, and an admin all of them', async () => {
	for (const [loginId, codes] of [
		['operator-a', ['E2E-A']],
		['manager-b', ['E2E-B']],
		['admin', ['E2E-A', 'E2E-B']],
	] as const) {
		const cookie = await login(test, loginId);
		const { data } = await graphql(test, GET_SITES, cookie);
		expect(data.getSites.map(({ siteCode }: { siteCode: string }) => siteCode)).toEqual(codes);

		for (const [siteId, code] of [
			[siteA, 'E2E-A'],
			[siteB, 'E2E-B'],
		] as const) {
			const allowed = (codes as readonly string[]).includes(code);
			expect((await graphql(test, GET_ROBOTS, cookie, { siteId })).code).toBe(allowed ? undefined : 'FORBIDDEN');
			expect(await join(cookie, siteId)).toBe(allowed);
		}
	}
});

it('takes a changed role, site or status from the database, not from the cookie', async () => {
	const id = await addMember(test, 'changing', 'ADMIN', []);
	const cookie = await login(test, 'changing');
	const { socket } = await connect(cookie);
	const joinNow = async () => (await socket.timeout(5000).emitWithAck('joinSite', siteA)).ok;
	expect(await joinNow()).toBe(true);

	await test.db.query(`UPDATE "members" SET "memberRole" = 'OPERATOR' WHERE "id" = $1`, [id]);
	expect((await graphql(test, GET_SITES, cookie)).data.getSites).toEqual([]);
	expect(await joinNow()).toBe(false);

	await test.db.query(`UPDATE "members" SET "memberStatus" = 'BLOCKED' WHERE "id" = $1`, [id]);
	expect((await graphql(test, GET_ME, cookie)).code).toBe('UNAUTHENTICATED');
});

it('closes the live connection of a member who is blocked or loses the site, and only those', async () => {
	const { SocketGateway } = await import('../src/socket/socket.gateway.js');
	const watch = async (loginId: string, siteId: string): Promise<Socket> => {
		const { socket } = await connect(await login(test, loginId));
		expect((await socket.timeout(5000).emitWithAck('joinSite', siteId)).ok).toBe(true);
		return socket;
	};
	const blocked = await addMember(test, 'soon-blocked', 'OPERATOR', [siteA]);
	const moved = await addMember(test, 'soon-moved', 'OPERATOR', [siteA]);
	const [first, second, third] = await Promise.all([
		watch('soon-blocked', siteA),
		watch('soon-moved', siteA),
		watch('operator-a', siteA),
	]);

	await test.app.get(SocketGateway).recheck();
	await test.db.query(`UPDATE "members" SET "memberStatus" = 'BLOCKED' WHERE "id" = $1`, [blocked]);
	await test.db.query(`DELETE FROM "site_members" WHERE "memberId" = $1`, [moved]);
	expect([first.connected, second.connected]).toEqual([true, true]);

	const closed = [first, second].map((socket) => new Promise((done) => socket.once('disconnect', done)));
	await test.app.get(SocketGateway).recheck();
	expect(await Promise.all(closed)).toEqual(['io server disconnect', 'io server disconnect']);
	expect(third.connected).toBe(true);
});

it('closes the live connection when the login expires', async () => {
	const jwt = test.app.get(JwtService);
	const { sub } = jwt.decode((await login(test, 'admin')).split('=')[1]);
	const { socket, error } = await connect(`hannaru_token=${await jwt.signAsync({ sub }, { expiresIn: 2 })}`);
	expect(error).toBeNull();
	await new Promise((closed) => socket.once('disconnect', closed));
	expect((await connect(`hannaru_token=${await jwt.signAsync({ sub }, { expiresIn: -1 })}`)).error).toBe(
		'UNAUTHENTICATED',
	);
});

it('refuses pages of another origin, even with a valid cookie', async () => {
	const cookie = await login(test, 'admin');
	expect((await connect(cookie, { origin: 'http://localhost:4000' })).error).toBe('websocket error');
	expect((await connect(cookie, { origin: process.env.WEB_ORIGIN })).error).toBeNull();

	const response = await fetch(`${test.url}/graphql`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', cookie, origin: 'http://localhost:4000' },
		body: JSON.stringify({ query: GET_ME }),
	});
	expect(response.headers.get('access-control-allow-origin')).toBe(process.env.WEB_ORIGIN);
	// Without a JSON body there is no CORS preflight, so the API itself must refuse such a request.
	const simple = await fetch(`${test.url}/graphql?query=${encodeURIComponent(GET_ME)}`, { headers: { cookie } });
	expect(simple.status).toBe(400);
});

// The last test of this file, because it uses up the failed logins of this computer.
it('stops an address after ten failed logins, also with the right password in between', async () => {
	const { LoginLimit } = await import('../src/components/auth/login-limit.js');
	const attempt = async (memberPassword: string, address: string) => {
		const response = await fetch(`${test.url}/graphql`, {
			method: 'POST',
			// Without a trusted proxy a visitor must not be able to pass for another address.
			headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
			body: JSON.stringify({ query: LOGIN, variables: { input: { loginId: 'admin', memberPassword } } }),
		});
		return ((await response.json()) as any).errors?.[0].extensions.code;
	};
	// Counted already: the three wrong logins of the test above.
	for (let i = 0; i < 6; i++) expect(await attempt('wrong', `10.0.0.${i}`)).toBe('UNAUTHENTICATED');
	expect(await attempt(PASSWORD, '10.0.1.1')).toBeUndefined();
	// Together, so that they are checked at the same moment. One is left.
	const together = await Promise.all(Array.from({ length: 5 }, (_, i) => attempt('wrong', `10.0.2.${i}`)));
	expect(together.toSorted()).toEqual([...Array(4).fill('TOO_MANY_ATTEMPTS'), 'UNAUTHENTICATED']);
	expect(await attempt(PASSWORD, '10.0.3.1')).toBe('TOO_MANY_ATTEMPTS');

	const limit = test.app.get(LoginLimit);
	expect(() => limit.begin('another address')).not.toThrow();
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 15 * 60 * 1000 });
	try {
		expect(await attempt(PASSWORD, '10.0.4.1')).toBeUndefined();
	} finally {
		vi.useRealTimers();
	}
});
