import { useRouter } from 'next/router';
import LinearProgress from '@mui/material/LinearProgress';
import { useTranslation } from 'next-i18next/pages';
import { RobotConnection } from '../../enums/robot.enum';
import type { Robot } from '../../types/robot/robot';

const activityOf = (robot: Robot): 'charging' | 'driving' | 'idle' => {
	if (robot.charging) return 'charging';
	return robot.driving ? 'driving' : 'idle';
};

const RobotPanel = ({ robots, loading }: { robots: Robot[]; loading: boolean }) => {
	const { t } = useTranslation();
	const online = robots.filter(({ connection }) => connection === RobotConnection.ONLINE).length;

	return (
		<aside className="robot-panel" aria-busy={loading}>
			<h2>{t('robots')}</h2>
			{robots.length > 0 && <p className="count">{t('online', { online, total: robots.length })}</p>}
			{!loading && robots.length === 0 && <p className="count">{t('empty.robots')}</p>}
			<ul>
				{robots.map((robot) => (
					<RobotItem key={robot.id} robot={robot} />
				))}
			</ul>
		</aside>
	);
};

const RobotItem = ({ robot }: { robot: Robot }) => {
	const { t } = useTranslation();
	const { locale } = useRouter();
	const isOnline = robot.connection === RobotConnection.ONLINE;
	const degrees = robot.theta === null ? null : (Math.round((robot.theta * 180) / Math.PI) + 360) % 360;

	return (
		<li className={isOnline ? 'online' : 'offline'}>
			{/* Closed, ten robots fit beside the map. */}
			<details>
				<summary>
					<h3>
						{robot.robotName}
						<span>{robot.serialNumber}</span>
					</h3>
					<p>
						<span className="state">
							{isOnline ? t(`activity.${activityOf(robot)}`) : t(`connection.${robot.connection}`)}
						</span>
						<span className="battery">
							<LinearProgress variant="determinate" value={robot.battery ?? 0} aria-label={t('field.battery')} />
							{robot.battery === null ? t('none') : `${Math.round(robot.battery)}%`}
						</span>
					</p>
				</summary>
				<dl>
					<div>
						<dt>{t('field.position')}</dt>
						<dd>
							{robot.x === null || robot.y === null ? t('none') : `${robot.x.toFixed(1)}, ${robot.y.toFixed(1)} m`}
						</dd>
					</div>
					<div>
						<dt>{t('field.heading')}</dt>
						<dd>{degrees === null ? t('none') : `${degrees}°`}</dd>
					</div>
					<div>
						<dt>{t('field.updated')}</dt>
						<dd>{robot.stateAt ? new Date(robot.stateAt).toLocaleTimeString(locale) : t('none')}</dd>
					</div>
				</dl>
				{!isOnline && robot.stateAt && <p className="last-known">{t('lastKnown')}</p>}
			</details>
		</li>
	);
};

export default RobotPanel;
