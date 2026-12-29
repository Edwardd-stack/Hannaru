import { useEffect, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { io } from 'socket.io-client';
import { GET_ROBOTS, GET_SESSION } from '../../apollo/user/query';
import { API_URL } from '../config';
import { mergeSnapshot, type RobotsById } from '../robots';
import type { Robot } from '../types/robot/robot';

export type LiveStatus = 'connecting' | 'live' | 'lost';

/**
 * The robots of one site, live. Every connection, also one after a loss, first joins the room of the site and
 * then loads all robots, so nothing that happened in between is missed. When the server refuses, the page asks
 * again who is logged in, and goes to the login page if nobody is.
 */
export const useLiveRobots = (siteId: string | undefined): { robots: Robot[]; status: LiveStatus } => {
	const client = useApolloClient();
	const [robots, setRobots] = useState<RobotsById>({});
	const [status, setStatus] = useState<LiveStatus>('connecting');

	useEffect(() => {
		if (!siteId) return;
		let active = true;
		const socket = io(API_URL, { transports: ['websocket'] });

		const askSession = () => void client.refetchQueries({ include: [GET_SESSION] }).catch(() => undefined);

		const load = async (): Promise<void> => {
			try {
				const { ok } = await socket.timeout(5000).emitWithAck('joinSite', siteId);
				if (!ok) {
					askSession();
					throw new Error('No access to this site');
				}
				const { data } = await client.query({
					query: GET_ROBOTS,
					variables: { input: { siteId } },
					fetchPolicy: 'network-only',
				});
				if (!active || !socket.connected) return;
				setRobots((live) => mergeSnapshot(live, data?.getRobots ?? []));
				setStatus('live');
			} catch {
				if (active) setStatus('lost');
			}
		};

		socket.on('connect', () => void load());
		socket.on('connect_error', ({ message }) => {
			setStatus('lost');
			if (message === 'UNAUTHENTICATED') askSession();
			// Socket.IO tries again by itself when the network failed, but not when the server refused.
			else if (!socket.active) setTimeout(() => active && socket.connect(), 3000);
		});
		socket.on('disconnect', (reason) => {
			if (!active) return;
			setStatus('lost');
			if (reason === 'io server disconnect') socket.connect(); // The login expired: ask once more.
		});
		socket.on('robotUpdated', (robot: Robot) => setRobots((live) => ({ ...live, [robot.id]: robot })));

		return () => {
			active = false;
			socket.disconnect();
			setRobots({});
			setStatus('connecting');
		};
	}, [client, siteId]);

	return { robots: Object.values(robots).sort((a, b) => a.serialNumber.localeCompare(b.serialNumber)), status };
};
