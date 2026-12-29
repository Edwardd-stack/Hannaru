import { gql, type TypedDocumentNode } from '@apollo/client';
import type { LoginInput, Member } from '../../libs/types/member/member';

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
