import { useState } from 'react';
import { ApolloClient, HttpLink, InMemoryCache } from '@apollo/client';
import { API_URL } from '../libs/config';

const createApolloClient = () =>
	new ApolloClient({
		ssrMode: typeof window === 'undefined',
		link: new HttpLink({ uri: `${API_URL}/graphql`, credentials: 'include' }),
		cache: new InMemoryCache(),
	});

export const useApollo = (): ApolloClient => useState(createApolloClient)[0];
