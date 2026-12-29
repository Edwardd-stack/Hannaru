import Head from 'next/head';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client/react';
import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import { GET_SITES } from '../apollo/user/query';
import TopBar from '../libs/components/layout/TopBar';
import RobotPanel from '../libs/components/map/RobotPanel';
import SiteMap from '../libs/components/map/SiteMap';
import { useLiveRobots } from '../libs/hooks/useLiveRobots';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const LiveMapPage = () => {
	const { t } = useTranslation();
	const { locale } = useRouter();
	const { data, error, loading, refetch } = useQuery(GET_SITES, { notifyOnNetworkStatusChange: true });
	const site = data?.getSites[0];
	const siteName = site && (locale === 'en' ? site.siteNameEn : site.siteNameKo);
	const { robots, status } = useLiveRobots(site?.id);

	return (
		<div className="control-room">
			<Head>
				<title>{t('title')}</title>
			</Head>
			<TopBar siteName={siteName} status={error ? 'lost' : status} />
			{site ? (
				<main className="live-view">
					<SiteMap site={site} siteName={siteName ?? site.siteCode} robots={robots} />
					<RobotPanel robots={robots} loading={status === 'connecting'} />
				</main>
			) : (
				<main className="notice" aria-busy={loading}>
					{error && !loading && (
						<>
							<p>{t('empty.error')}</p>
							<Button variant="contained" onClick={() => void refetch().catch(() => undefined)}>
								{t('empty.retry')}
							</Button>
						</>
					)}
					{data && <p>{t('empty.site')}</p>}
				</main>
			)}
		</div>
	);
};

export default LiveMapPage;
