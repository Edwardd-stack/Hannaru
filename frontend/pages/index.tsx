import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next/pages';
import AlarmPanel from '../libs/components/alarm/AlarmPanel';
import MemberMenu from '../libs/components/layout/MemberMenu';
import SessionNotice from '../libs/components/layout/SessionNotice';
import SiteSelect, { siteNameOf } from '../libs/components/layout/SiteSelect';
import TopBar from '../libs/components/layout/TopBar';
import RobotPanel from '../libs/components/map/RobotPanel';
import SiteMap from '../libs/components/map/SiteMap';
import MissionPanel from '../libs/components/mission/MissionPanel';
import { MemberRole } from '../libs/enums/member.enum';
import { useLiveSite } from '../libs/hooks/useLiveSite';
import { useSession } from '../libs/hooks/useSession';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const LiveMapPage = () => {
	const { t } = useTranslation();
	const { locale } = useRouter();
	const session = useSession();
	const { member, sites, site, isLoggedOut, error, loading } = session;
	const { robots, missions, alarms, status } = useLiveSite(site?.id);
	const liveStatus = error ? 'lost' : status;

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
				{site && member && (
					<Link href={{ pathname: '/history', query: { site: site.siteCode } }}>{t('history.title')}</Link>
				)}
				{site && member && member.memberRole !== MemberRole.OPERATOR && (
					<Link href={{ pathname: '/logs', query: { site: site.siteCode } }}>{t('audit.title')}</Link>
				)}
				{member && <MemberMenu member={member} />}
			</TopBar>
			{member && site ? (
				<main className="live-view">
					<div>
						<AlarmPanel key={`alarms-${site.id}`} alarms={alarms} robots={robots} isLive={status === 'live'} />
						<SiteMap site={site} siteName={siteNameOf(site, locale)} robots={robots} />
						<MissionPanel
							key={site.id}
							member={member}
							site={site}
							robots={robots}
							missions={missions}
							isLive={status === 'live'}
						/>
					</div>
					<RobotPanel robots={robots} loading={status === 'connecting'} />
				</main>
			) : (
				<SessionNotice {...session} />
			)}
		</div>
	);
};

export default LiveMapPage;
