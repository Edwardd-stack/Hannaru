import { gql, type TypedDocumentNode } from '@apollo/client';
import type { Alarm } from '../../libs/types/alarm/alarm';
import type { AuditLog } from '../../libs/types/audit/audit-log';
import type { Member } from '../../libs/types/member/member';
import type { Mission, MissionHistoryInput, PastMission } from '../../libs/types/mission/mission';
import type { Robot } from '../../libs/types/robot/robot';
import type { Site } from '../../libs/types/site/site';

/** Who is logged in, and the sites they may see. */
export const GET_SESSION: TypedDocumentNode<{ getMe: Member; getSites: Site[] }, Record<string, never>> = gql`
	query GetSession {
		getMe {
			id
			loginId
			memberName
			memberRole
		}
		getSites {
			id
			siteCode
			siteNameKo
			siteNameEn
			mapWidth
			mapHeight
			mapAreas {
				type
				label
				x
				y
				width
				height
			}
		}
	}
`;

interface SiteStateVariables {
	robots: { siteId: string };
	missions: { siteId: string };
	alarms: { siteId: string };
}

interface SiteStateData {
	getRobots: Robot[];
	getMissions: Mission[];
	getAlarms: Alarm[];
}

/** Everything that changes live at one site. */
export const GET_SITE_STATE: TypedDocumentNode<SiteStateData, SiteStateVariables> = gql`
	query GetSiteState($robots: RobotsInquiry!, $missions: MissionsInquiry!, $alarms: AlarmsInquiry!) {
		getRobots(input: $robots) {
			id
			siteId
			robotName
			manufacturer
			serialNumber
			connection
			x
			y
			theta
			battery
			charging
			driving
			stateAt
			version
		}
		getMissions(input: $missions) {
			id
			siteId
			pickup
			dropoff
			missionStatus
			robotId
			failureCode
			createdAt
			version
		}
		getAlarms(input: $alarms) {
			id
			siteId
			alarmCode
			mission {
				id
				pickup
				dropoff
				robotId
			}
			createdAt
			acknowledgedAt
			version
		}
	}
`;

interface AuditLogsData {
	getAuditLogs: AuditLog[];
	getRobots: Pick<Robot, 'id' | 'robotName'>[];
}

interface AuditLogsVariables {
	input: { siteId: string; before?: string };
	robots: { siteId: string };
}

export const GET_AUDIT_LOGS: TypedDocumentNode<AuditLogsData, AuditLogsVariables> = gql`
	query GetAuditLogs($input: AuditLogsInquiry!, $robots: RobotsInquiry!) {
		getAuditLogs(input: $input) {
			id
			member {
				id
				memberName
				loginId
			}
			command
			input {
				robotId
				pickup
				dropoff
			}
			mission {
				id
				pickup
				dropoff
				missionStatus
			}
			result
			createdAt
		}
		getRobots(input: $robots) {
			id
			robotName
		}
	}
`;

export const GET_ROBOTS: TypedDocumentNode<
	{ getRobots: Pick<Robot, 'id' | 'robotName'>[] },
	{ input: { siteId: string } }
> = gql`
	query GetRobots($input: RobotsInquiry!) {
		getRobots(input: $input) {
			id
			robotName
		}
	}
`;

export const GET_MISSION_HISTORY: TypedDocumentNode<
	{ getMissionHistory: Omit<PastMission, 'siteId' | 'version'>[] },
	{ input: MissionHistoryInput }
> = gql`
	query GetMissionHistory($input: MissionHistoryInquiry!) {
		getMissionHistory(input: $input) {
			id
			pickup
			dropoff
			missionStatus
			robotId
			failureCode
			createdAt
			events {
				id
				missionStatus
				createdAt
			}
		}
	}
`;
