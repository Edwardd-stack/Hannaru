import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client/react';
import { GET_SESSION } from '../../apollo/user/query';
import { isUnauthenticated } from '../errors';

/** Who is logged in and which of their sites the address names. Without a login it goes to the login page. */
export const useSession = () => {
	const { query, replace } = useRouter();
	const { data, error, loading, refetch } = useQuery(GET_SESSION, { notifyOnNetworkStatusChange: true });
	const isLoggedOut = isUnauthenticated(error);
	const sites = isLoggedOut ? [] : (data?.getSites ?? []);
	const site = sites.find(({ siteCode }) => siteCode === query.site) ?? sites[0];

	useEffect(() => {
		if (isLoggedOut) void replace('/login');
	}, [isLoggedOut, replace]);

	return { member: isLoggedOut ? undefined : data?.getMe, sites, site, isLoggedOut, error, loading, refetch };
};
