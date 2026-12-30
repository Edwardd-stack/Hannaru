import { CombinedGraphQLErrors } from '@apollo/client';

/** The `extensions.code` of the API's first error, or undefined for a network problem. */
export const codeOf = (error: unknown): string | undefined =>
	CombinedGraphQLErrors.is(error) ? (error.errors[0]?.extensions?.code as string | undefined) : undefined;

/** The text for a login that did not work. */
export const loginErrorKey = (error: unknown): string =>
	({ UNAUTHENTICATED: 'login.wrong', TOO_MANY_ATTEMPTS: 'login.tooMany' })[codeOf(error) ?? ''] ?? 'empty.error';

export const isUnauthenticated = (error: unknown): boolean => codeOf(error) === 'UNAUTHENTICATED';
