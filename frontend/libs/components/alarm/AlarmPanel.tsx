import { useRouter } from 'next/router';
import { useMutation } from '@apollo/client/react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import { ACKNOWLEDGE_ALARM } from '../../../apollo/user/mutation';
import { useCommand } from '../../hooks/useCommand';
import type { Alarm } from '../../types/alarm/alarm';
import type { Robot } from '../../types/robot/robot';

interface AlarmPanelProps {
	alarms: Alarm[];
	robots: Robot[];
	/** False while the live data is missing or old. */
	isLive: boolean;
}

/** Alarms that nobody has acknowledged yet. One disappears when its live message says that somebody has. */
const AlarmPanel = ({ alarms, robots, isLive }: AlarmPanelProps) => {
	const { t } = useTranslation();
	const { locale } = useRouter();
	const { run, refusal, clearRefusal } = useCommand();
	const [acknowledgeAlarm, { loading }] = useMutation(ACKNOWLEDGE_ALARM);

	if (alarms.length === 0 && !refusal) return null;
	return (
		<section className="alarm-panel" aria-label={t('alarm.title', { count: alarms.length })}>
			{alarms.length > 1 && <h2>{t('alarm.title', { count: alarms.length })}</h2>}
			{refusal && (
				<Alert severity="info" onClose={clearRefusal}>
					{t(refusal)}
				</Alert>
			)}
			{alarms.map(({ id, alarmCode, mission, createdAt }) => (
				<Alert
					key={id}
					severity="error"
					variant="filled"
					icon={false}
					action={
						<Button
							variant="contained"
							color="inherit"
							disabled={!isLive || loading}
							onClick={() => void run(() => acknowledgeAlarm({ variables: { input: { alarmId: id } } }))}
						>
							{t('alarm.acknowledge')}
						</Button>
					}
				>
					<strong>
						{robots.find((robot) => robot.id === mission.robotId)?.robotName} · {mission.pickup} → {mission.dropoff}
					</strong>{' '}
					<time dateTime={createdAt}>{new Date(createdAt).toLocaleString(locale)}</time>
					<br />
					{t([`mission.failure.${alarmCode}`, 'mission.failure.other'], { code: alarmCode })}
				</Alert>
			))}
		</section>
	);
};

export default AlarmPanel;
