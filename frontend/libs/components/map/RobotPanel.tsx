import type { CSSProperties } from 'react';
import { useRouter } from 'next/router';
import LinearProgress from '@mui/material/LinearProgress';
import { useTranslation } from 'next-i18next/pages';
import { RobotConnection } from '../../enums/robot.enum';
import { goalOf, stateOf, stateTextOf } from '../../robot';
import type { Mission } from '../../types/mission/mission';
import type { Robot } from '../../types/robot/robot';
import RobotMark from './RobotMark';

/** Percent below which the battery is drawn in red. */
const LOW_BATTERY = 25;

interface RobotPanelProps {
	robots: Robot[];
	missions: Mission[];
	loading: boolean;
}

const RobotPanel = ({ robots, missions, loading }: RobotPanelProps) => {
	const { t } = useTranslation();
	const online = robots.filter(({ connection }) => connection === RobotConnection.ONLINE).length;

	return (
		<section className="robot-panel" aria-busy={loading}>
			<header>
				<h2>{t('robots')}</h2>
				{robots.length > 0 && <p className="count">{t('online', { online, total: robots.length })}</p>}
			</header>
			{!loading && robots.length === 0 && <p className="count">{t('empty.robots')}</p>}
			{/* On a wide screen the list runs down two columns. */}
			<ul style={{ '--rows': Math.ceil(robots.length / 2) } as CSSProperties}>
				{robots.map((robot) => (
					<RobotItem key={robot.id} robot={robot} goal={goalOf(robot, missions)} />
				))}
			</ul>
		</section>
	);
};

const RobotItem = ({ robot, goal }: { robot: Robot; goal?: string }) => {
	const { t } = useTranslation();
	const { locale } = useRouter();
	const degrees = robot.theta === null ? null : (Math.round((robot.theta * 180) / Math.PI) + 360) % 360;

	return (
		<li data-state={stateOf(robot)}>
			{/* Closed, ten robots fit on one screen with the map. */}
			<details>
				<summary>
					<RobotMark robot={robot} />
					<div>
						<h3>{robot.robotName}</h3>
						<p className="state">
							{t(stateTextOf(robot))}
							{goal && ` · ${t('activity.goal', { goal })}`}
						</p>
					</div>
					<LinearProgress
						variant="determinate"
						color={robot.battery !== null && robot.battery < LOW_BATTERY ? 'error' : 'inherit'}
						value={robot.battery ?? 0}
						aria-label={t('field.battery')}
					/>
					<span className="battery">{robot.battery === null ? t('none') : `${Math.round(robot.battery)}%`}</span>
				</summary>
				<dl>
					<div>
						<dt>{t('field.serialNumber')}</dt>
						<dd>{robot.serialNumber}</dd>
					</div>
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
				{robot.connection !== RobotConnection.ONLINE && robot.stateAt && <p className="last-known">{t('lastKnown')}</p>}
			</details>
		</li>
	);
};

export default RobotPanel;
