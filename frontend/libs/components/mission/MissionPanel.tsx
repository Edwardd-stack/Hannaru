import { useState, type FormEvent } from 'react';
import { useMutation } from '@apollo/client/react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import { ASSIGN_MISSION, CANCEL_MISSION, CREATE_MISSION } from '../../../apollo/user/mutation';
import { codeOf } from '../../errors';
import { MemberRole } from '../../enums/member.enum';
import { MissionStatus } from '../../enums/mission.enum';
import { RobotConnection } from '../../enums/robot.enum';
import { MapAreaType } from '../../enums/site.enum';
import type { Member } from '../../types/member/member';
import type { Mission } from '../../types/mission/mission';
import type { Robot } from '../../types/robot/robot';
import type { Site } from '../../types/site/site';

interface MissionPanelProps {
	member: Member;
	site: Site;
	robots: Robot[];
	missions: Mission[];
	/** False while the live data is missing or old. Commands wait until it is back. */
	isLive: boolean;
}

/** Creates missions and chooses their robots. The list itself changes only through the live messages. */
const MissionPanel = ({ member, site, robots, missions, isLive }: MissionPanelProps) => {
	const { t, i18n } = useTranslation();
	const [refusal, setRefusal] = useState<string | null>(null);
	const [createMission, creating] = useMutation(CREATE_MISSION);
	const [assignMission, assigning] = useMutation(ASSIGN_MISSION);
	const [cancelMission, cancelling] = useMutation(CANCEL_MISSION);
	const isLocked = !isLive || creating.loading || assigning.loading || cancelling.loading;

	const stations = site.mapAreas.flatMap(({ type, label }) => (type === MapAreaType.STACK && label ? [label] : []));
	const isWithRobot = ({ missionStatus }: Mission) =>
		missionStatus === MissionStatus.ASSIGNED ||
		missionStatus === MissionStatus.ACCEPTED ||
		missionStatus === MissionStatus.CANCELLING;
	const busy = new Set(missions.filter(isWithRobot).map(({ robotId }) => robotId));
	const freeRobots = robots.filter(({ id, connection }) => connection === RobotConnection.ONLINE && !busy.has(id));

	const run = async (command: () => Promise<unknown>): Promise<void> => {
		setRefusal(null);
		try {
			await command();
		} catch (error) {
			const code = codeOf(error);
			setRefusal(code && i18n.exists(`refusal.${code}`) ? `refusal.${code}` : 'refusal.other');
		}
	};

	const create = (event: FormEvent<HTMLFormElement>): void => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const input = { siteId: site.id, pickup: String(form.get('pickup')), dropoff: String(form.get('dropoff')) };
		void run(() => createMission({ variables: { input } }));
	};

	const assign = (event: FormEvent<HTMLFormElement>, missionId: string): void => {
		event.preventDefault();
		const robotId = String(new FormData(event.currentTarget).get('robotId'));
		void run(() => assignMission({ variables: { input: { missionId, robotId } } }));
	};

	/** Also while the robot is stopping: the request may have got lost, and asking again is harmless. */
	const isCancellable = (mission: Mission) =>
		member.memberRole !== MemberRole.OPERATOR &&
		(mission.missionStatus === MissionStatus.PENDING || isWithRobot(mission));

	return (
		<section className="mission-panel">
			<h2>{t('mission.title')}</h2>
			<form onSubmit={create}>
				<label>
					{t('mission.pickup')} <StationSelect name="pickup" stations={stations} initial={stations[0]} />
				</label>
				<label>
					{t('mission.dropoff')} <StationSelect name="dropoff" stations={stations} initial={stations[1]} />
				</label>
				<Button type="submit" variant="contained" size="small" disabled={isLocked}>
					{t('mission.create')}
				</Button>
			</form>
			{refusal && (
				<Alert severity="error" onClose={() => setRefusal(null)}>
					{t(refusal)}
				</Alert>
			)}
			{isLive && missions.length === 0 && <p className="count">{t('mission.empty')}</p>}
			<ul>
				{missions.map((mission) => (
					<li key={mission.id}>
						<strong>
							{mission.pickup} → {mission.dropoff}
						</strong>
						<span className="state">{t(`mission.status.${mission.missionStatus}`)}</span>
						{mission.failureCode && (
							<span className="failure">
								{t([`mission.failure.${mission.failureCode}`, 'mission.failure.other'], { code: mission.failureCode })}
							</span>
						)}
						{mission.missionStatus === MissionStatus.PENDING ? (
							<form onSubmit={(event) => assign(event, mission.id)}>
								<select name="robotId" aria-label={t('mission.robot')} disabled={freeRobots.length === 0}>
									{freeRobots.length === 0 && <option>{t('mission.noRobot')}</option>}
									{freeRobots.map(({ id, robotName }) => (
										<option key={id} value={id}>
											{robotName}
										</option>
									))}
								</select>
								<Button type="submit" size="small" disabled={isLocked || freeRobots.length === 0}>
									{t('mission.assign')}
								</Button>
							</form>
						) : (
							<span>{robots.find(({ id }) => id === mission.robotId)?.robotName}</span>
						)}
						{isCancellable(mission) && (
							<Button
								size="small"
								color="inherit"
								disabled={isLocked}
								onClick={() => void run(() => cancelMission({ variables: { input: { missionId: mission.id } } }))}
							>
								{t(mission.missionStatus === MissionStatus.CANCELLING ? 'mission.cancelAgain' : 'mission.cancel')}
							</Button>
						)}
					</li>
				))}
			</ul>
		</section>
	);
};

const StationSelect = ({ name, stations, initial }: { name: string; stations: string[]; initial?: string }) => (
	<select name={name} defaultValue={initial}>
		{stations.map((label) => (
			<option key={label}>{label}</option>
		))}
	</select>
);

export default MissionPanel;
