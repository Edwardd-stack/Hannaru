import { CombinedGraphQLErrors } from '@apollo/client';

/** The `extensions.code` of the API's first error, or undefined for a network problem. */
export const codeOf = (error: unknown): string | undefined =>
	CombinedGraphQLErrors.is(error) ? (error.errors[0]?.extensions?.code as string | undefined) : undefined;

export const isUnauthenticated = (error: unknown): boolean => codeOf(error) === 'UNAUTHENTICATED';
