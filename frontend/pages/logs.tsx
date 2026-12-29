import { useTranslation } from 'next-i18next/pages';
import AuditTable from '../libs/components/audit/AuditTable';
import RecordsPage from '../libs/components/layout/RecordsPage';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const LogsPage = () => {
	const { t } = useTranslation();
	return (
		<RecordsPage title={t('audit.title')} note={t('audit.note')}>
			{(site) => <AuditTable key={site.id} siteId={site.id} />}
		</RecordsPage>
	);
};

export default LogsPage;
