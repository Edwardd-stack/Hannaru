import { useEffect, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { io } from 'socket.io-client';
import { GET_ROBOTS } from '../../apollo/user/query';
import { API_URL } from '../config';
import { mergeSnapshot, type RobotsById } from '../robots';
import type { Robot } from '../types/robot/robot';

export type LiveStatus = 'connecting' | 'live' | 'lost';

/**
 * The robots of one site, live. Every connection, also one after a loss, first joins the room of the site and
 * then loads all robots, so nothing that happened in between is missed.
 */
export const useLiveRobots = (siteId: string | undefined): { robots: Robot[]; status: LiveStatus } => {
	const client = useApolloClient();
	const [robots, setRobots] = useState<RobotsById>({});
	const [status, setStatus] = useState<LiveStatus>('connecting');

	useEffect(() => {
		if (!siteId) return;
		let active = true;
		const socket = io(API_URL, { transports: ['websocket'] });

		const load = async (): Promise<void> => {
			try {
				const { ok } = await socket.timeout(5000).emitWithAck('joinSite', siteId);
				if (!ok) throw new Error('The site does not exist');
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
		socket.on('connect_error', () => setStatus('lost'));
		socket.on('disconnect', () => active && setStatus('lost'));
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
