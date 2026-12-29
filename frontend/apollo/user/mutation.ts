import { gql, type TypedDocumentNode } from '@apollo/client';
import type { LoginInput, Member } from '../../libs/types/member/member';
import type { Mission, MissionInput } from '../../libs/types/mission/mission';

export const LOGIN: TypedDocumentNode<{ login: Pick<Member, 'id'> }, { input: LoginInput }> = gql`
	mutation Login($input: LoginInput!) {
		login(input: $input) {
			id
		}
	}
`;

export const LOGOUT: TypedDocumentNode<{ logout: boolean }, Record<string, never>> = gql`
	mutation Logout {
		logout
	}
`;

/** What the page shows comes from the live messages, so the answers carry no more than the id. */
type Changed = Pick<Mission, 'id'>;

export const CREATE_MISSION: TypedDocumentNode<{ createMission: Changed }, { input: MissionInput }> = gql`
	mutation CreateMission($input: MissionInput!) {
		createMission(input: $input) {
			id
		}
	}
`;

export const ASSIGN_MISSION: TypedDocumentNode<
	{ assignMission: Changed },
	{ input: { missionId: string; robotId: string } }
> = gql`
	mutation AssignMission($input: AssignMissionInput!) {
		assignMission(input: $input) {
			id
		}
	}
`;

export const CANCEL_MISSION: TypedDocumentNode<{ cancelMission: Changed }, { input: { missionId: string } }> = gql`
	mutation CancelMission($input: CancelMissionInput!) {
		cancelMission(input: $input) {
			id
		}
	}
`;

export const ACKNOWLEDGE_ALARM: TypedDocumentNode<{ acknowledgeAlarm: Changed }, { input: { alarmId: string } }> = gql`
	mutation AcknowledgeAlarm($input: AcknowledgeAlarmInput!) {
		acknowledgeAlarm(input: $input) {
			id
		}
	}
`;
