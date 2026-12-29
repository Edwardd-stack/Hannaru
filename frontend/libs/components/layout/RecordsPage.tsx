import type { ReactNode } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useTranslation } from 'next-i18next/pages';
import { useSession } from '../../hooks/useSession';
import type { Site } from '../../types/site/site';
import MemberMenu from './MemberMenu';
import SessionNotice from './SessionNotice';
import SiteSelect from './SiteSelect';
import TopBar from './TopBar';

interface RecordsPageProps {
	title: string;
	note: string;
	children: (site: Site) => ReactNode;
}

/** A page with the records of one site, away from the live map. */
const RecordsPage = ({ title, note, children }: RecordsPageProps) => {
	const { t } = useTranslation();
	const session = useSession();
	const { member, sites, site } = session;

	return (
		<div className="control-room">
			<Head>
				<title>{`${title} · ${t('title')}`}</title>
			</Head>
			<TopBar>
				{site && <SiteSelect sites={sites} site={site} />}
				{site && <Link href={{ pathname: '/', query: { site: site.siteCode } }}>{t('liveMap')}</Link>}
				{member && <MemberMenu member={member} />}
			</TopBar>
			{site ? (
				<main className="records-page">
					<h2>{title}</h2>
					<p>{note}</p>
					{children(site)}
				</main>
			) : (
				<SessionNotice {...session} />
			)}
		</div>
	);
};

export default RecordsPage;
