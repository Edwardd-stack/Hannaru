import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'next-i18next/pages';
import { GET_ROBOTS } from '../../../apollo/user/query';
import { MissionStatus } from '../../enums/mission.enum';
import HistoryTable from './HistoryTable';

const CLOSED_STATUSES = [MissionStatus.COMPLETED, MissionStatus.FAILED, MissionStatus.CANCELLED];

/** The first moment of a day, or of a day after it, in the time zone of the browser. */
const startOf = (day: string, daysLater = 0): string => {
	const start = new Date(`${day}T00:00`);
	start.setDate(start.getDate() + daysLater);
	return start.toISOString();
};

/** Finds the closed missions of a site. */
const MissionHistory = ({ siteId }: { siteId: string }) => {
	const { t } = useTranslation();
	const { data } = useQuery(GET_ROBOTS, { variables: { input: { siteId } } });
	const [missionStatus, setMissionStatus] = useState('');
	const [robotId, setRobotId] = useState('');
	const [firstDay, setFirstDay] = useState('');
	const [lastDay, setLastDay] = useState('');
	const robots = data?.getRobots ?? [];

	const input = {
		siteId,
		...(missionStatus && { missionStatus: missionStatus as MissionStatus }),
		...(robotId && { robotId }),
		...(firstDay && { from: startOf(firstDay) }),
		...(lastDay && { to: startOf(lastDay, 1) }), // the last day belongs to the period
	};

	return (
		<>
			<div className="filters">
				<label>
					{t('history.result')}{' '}
					<select value={missionStatus} onChange={({ target }) => setMissionStatus(target.value)}>
						<option value="">{t('history.all')}</option>
						{CLOSED_STATUSES.map((status) => (
							<option key={status} value={status}>
								{t(`mission.status.${status}`)}
							</option>
						))}
					</select>
				</label>
				<label>
					{t('mission.robot')}{' '}
					<select value={robotId} onChange={({ target }) => setRobotId(target.value)}>
						<option value="">{t('history.all')}</option>
						{robots.map(({ id, robotName }) => (
							<option key={id} value={id}>
								{robotName}
							</option>
						))}
					</select>
				</label>
				<label>
					{t('history.firstDay')}{' '}
					<input type="date" value={firstDay} max={lastDay} onChange={({ target }) => setFirstDay(target.value)} />
				</label>
				<label>
					{t('history.lastDay')}{' '}
					<input type="date" value={lastDay} min={firstDay} onChange={({ target }) => setLastDay(target.value)} />
				</label>
			</div>
			<HistoryTable key={JSON.stringify(input)} input={input} robots={robots} />
		</>
	);
};

export default MissionHistory;
