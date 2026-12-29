import Head from 'next/head';
import Link from 'next/link';
import { useTranslation } from 'next-i18next/pages';
import AuditTable from '../libs/components/audit/AuditTable';
import MemberMenu from '../libs/components/layout/MemberMenu';
import SessionNotice from '../libs/components/layout/SessionNotice';
import SiteSelect from '../libs/components/layout/SiteSelect';
import TopBar from '../libs/components/layout/TopBar';
import { useSession } from '../libs/hooks/useSession';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const LogsPage = () => {
	const { t } = useTranslation();
	const session = useSession();
	const { member, sites, site } = session;

	return (
		<div className="control-room">
			<Head>
				<title>{`${t('audit.title')} · ${t('title')}`}</title>
			</Head>
			<TopBar>
				{site && <SiteSelect sites={sites} site={site} />}
				{site && <Link href={{ pathname: '/', query: { site: site.siteCode } }}>{t('audit.back')}</Link>}
				{member && <MemberMenu member={member} />}
			</TopBar>
			{site ? (
				<main className="audit-page">
					<h2>{t('audit.title')}</h2>
					<p>{t('audit.note')}</p>
					<AuditTable key={site.id} siteId={site.id} />
				</main>
			) : (
				<SessionNotice {...session} />
			)}
		</div>
	);
};

export default LogsPage;
