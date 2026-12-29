import { gql, type TypedDocumentNode } from '@apollo/client';
import type { Robot } from '../../libs/types/robot/robot';
import type { Site } from '../../libs/types/site/site';

export const GET_SITES: TypedDocumentNode<{ getSites: Site[] }, Record<string, never>> = gql`
	query GetSites {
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

export const GET_ROBOTS: TypedDocumentNode<{ getRobots: Robot[] }, { input: { siteId: string } }> = gql`
	query GetRobots($input: RobotsInquiry!) {
		getRobots(input: $input) {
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
	}
`;
