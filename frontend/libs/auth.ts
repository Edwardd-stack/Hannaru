import { CombinedGraphQLErrors } from '@apollo/client';

/** True when the API answered that there is no valid login, false for a network or server problem. */
export const isUnauthenticated = (error: unknown): boolean =>
	CombinedGraphQLErrors.is(error) && error.errors.some(({ extensions }) => extensions?.code === 'UNAUTHENTICATED');
