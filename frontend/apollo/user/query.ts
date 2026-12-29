import { gql, type TypedDocumentNode } from '@apollo/client';
import type { Alarm } from '../../libs/types/alarm/alarm';
import type { Member } from '../../libs/types/member/member';
import type { Mission } from '../../libs/types/mission/mission';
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
