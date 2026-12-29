import type { GraphQLFormattedError } from 'graphql';

/** Gives an exception with its own `code`, such as `new ConflictException({ code, message })`, that code in GraphQL. */
export const formatError = ({ message, locations, path, extensions }: GraphQLFormattedError): GraphQLFormattedError => {
	const { code } = (extensions?.originalError ?? {}) as { code?: string };
	return { message, locations, path, extensions: code ? { ...extensions, code } : extensions };
};
