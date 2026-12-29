import { useTranslation } from 'next-i18next/pages';
import MissionHistory from '../libs/components/history/MissionHistory';
import RecordsPage from '../libs/components/layout/RecordsPage';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const HistoryPage = () => {
	const { t } = useTranslation();
	return (
		<RecordsPage title={t('history.title')} note={t('history.note')}>
			{(site) => <MissionHistory key={site.id} siteId={site.id} />}
		</RecordsPage>
	);
};

export default HistoryPage;
