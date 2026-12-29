import { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client/react';
import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import { GET_SESSION } from '../apollo/user/query';
import { isUnauthenticated } from '../libs/errors';
import AlarmPanel from '../libs/components/alarm/AlarmPanel';
import MemberMenu from '../libs/components/layout/MemberMenu';
import SiteSelect, { siteNameOf } from '../libs/components/layout/SiteSelect';
import TopBar from '../libs/components/layout/TopBar';
import RobotPanel from '../libs/components/map/RobotPanel';
import SiteMap from '../libs/components/map/SiteMap';
import MissionPanel from '../libs/components/mission/MissionPanel';
import { useLiveSite } from '../libs/hooks/useLiveSite';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const LiveMapPage = () => {
	const { t } = useTranslation();
	const { locale, query, replace } = useRouter();
	const { data, error, loading, refetch } = useQuery(GET_SESSION, { notifyOnNetworkStatusChange: true });
	const isLoggedOut = isUnauthenticated(error);
	const sites = isLoggedOut ? [] : (data?.getSites ?? []);
	const site = sites.find(({ siteCode }) => siteCode === query.site) ?? sites[0];
	const { robots, missions, alarms, status } = useLiveSite(site?.id);
	const liveStatus = error ? 'lost' : status;

	useEffect(() => {
		if (isLoggedOut) void replace('/login');
	}, [isLoggedOut, replace]);

	return (
		<div className="control-room">
			<Head>
				<title>{t('title')}</title>
			</Head>
			<TopBar>
				{site && <SiteSelect sites={sites} site={site} />}
				{(site || loading || error) && !isLoggedOut && (
					<p className={`live-status ${liveStatus}`} role="status">
						{t(`status.${liveStatus}`)}
					</p>
				)}
				{data && !isLoggedOut && <MemberMenu member={data.getMe} />}
			</TopBar>
			{data && site ? (
				<main className="live-view">
					<div>
						<AlarmPanel key={`alarms-${site.id}`} alarms={alarms} robots={robots} isLive={status === 'live'} />
						<SiteMap site={site} siteName={siteNameOf(site, locale)} robots={robots} />
						<MissionPanel
							key={site.id}
							member={data.getMe}
							site={site}
							robots={robots}
							missions={missions}
							isLive={status === 'live'}
						/>
					</div>
					<RobotPanel robots={robots} loading={status === 'connecting'} />
				</main>
			) : (
				<main className="notice" aria-busy={loading || isLoggedOut}>
					{error && !loading && !isLoggedOut && (
						<>
							<p>{t('empty.error')}</p>
							<Button variant="contained" onClick={() => void refetch().catch(() => undefined)}>
								{t('empty.retry')}
							</Button>
						</>
					)}
					{data && !isLoggedOut && <p>{t('empty.site')}</p>}
				</main>
			)}
		</div>
	);
};

export default LiveMapPage;
