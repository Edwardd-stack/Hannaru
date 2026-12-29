import { useState } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client/react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import { GET_MISSION_HISTORY } from '../../../apollo/user/query';
import type { MissionHistoryInput } from '../../types/mission/mission';
import type { Robot } from '../../types/robot/robot';

/** The API sends this many missions at a time. */
const PAGE = 50;

interface HistoryTableProps {
	input: MissionHistoryInput;
	robots: Pick<Robot, 'id' | 'robotName'>[];
}

/** Closed missions with every status they reached, newest first. */
const HistoryTable = ({ input, robots }: HistoryTableProps) => {
	const { t } = useTranslation();
	const { locale } = useRouter();
	const [isComplete, setIsComplete] = useState(false);
	const { data, error, loading, fetchMore } = useQuery(GET_MISSION_HISTORY, {
		variables: { input },
		fetchPolicy: 'network-only',
		nextFetchPolicy: 'cache-first',
		notifyOnNetworkStatusChange: true,
	});
	const missions = data?.getMissionHistory ?? [];

	/** The time alone, unless it was on another day than the creation. */
	const timeOf = (moment: string, createdAt: string): string => {
		const [at, created] = [new Date(moment), new Date(createdAt)];
		return at.toDateString() === created.toDateString() ? at.toLocaleTimeString(locale) : at.toLocaleString(locale);
	};

	const showOlder = async (): Promise<void> => {
		await fetchMore({
			variables: { input: { ...input, before: missions.at(-1)?.id } },
			updateQuery: (shown, { fetchMoreResult }) => {
				if (fetchMoreResult.getMissionHistory.length < PAGE) setIsComplete(true);
				return { getMissionHistory: [...shown.getMissionHistory, ...fetchMoreResult.getMissionHistory] };
			},
		}).catch(() => undefined); // The button stays, so the member can try again.
	};

	if (error) return <Alert severity="error">{t('empty.error')}</Alert>;
	return (
		<div className="records-table" aria-busy={loading}>
			<table>
				<thead>
					<tr>
						<th>{t('history.created')}</th>
						<th>{t('history.mission')}</th>
						<th>{t('mission.robot')}</th>
						<th>{t('history.result')}</th>
						<th>{t('history.changes')}</th>
					</tr>
				</thead>
				<tbody>
					{missions.map(({ id, createdAt, pickup, dropoff, robotId, missionStatus, failureCode, events }) => (
						<tr key={id} className={failureCode ? 'refused' : undefined}>
							<td>
								<time dateTime={createdAt}>{new Date(createdAt).toLocaleString(locale)}</time>
							</td>
							<td>
								{pickup} → {dropoff}
							</td>
							<td>{robots.find((robot) => robot.id === robotId)?.robotName}</td>
							<td className="result">
								{t(`mission.status.${missionStatus}`)}
								{failureCode && (
									<>
										<br />
										{t([`mission.failure.${failureCode}`, 'mission.failure.other'], { code: failureCode })}
									</>
								)}
							</td>
							<td>
								<ol>
									{events.map((event) => (
										<li key={event.id}>
											<time dateTime={event.createdAt}>{timeOf(event.createdAt, createdAt)}</time>{' '}
											{t(`mission.status.${event.missionStatus}`)}
										</li>
									))}
								</ol>
								{/* Missions from before the history was kept. */}
								{events.at(-1)?.missionStatus !== missionStatus && <span>{t('history.incomplete')}</span>}
							</td>
						</tr>
					))}
				</tbody>
			</table>
			{data && missions.length === 0 && <p>{t('history.empty')}</p>}
			{missions.length >= PAGE && !isComplete && (
				<Button size="small" disabled={loading} onClick={() => void showOlder()}>
					{t('older')}
				</Button>
			)}
		</div>
	);
};

export default HistoryTable;
