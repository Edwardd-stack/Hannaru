import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next/pages';
import type { LiveStatus } from '../../hooks/useLiveRobots';

const TopBar = ({ siteName, status }: { siteName?: string; status: LiveStatus }) => {
	const { t } = useTranslation();
	const { locale, asPath } = useRouter();
	const other = locale === 'en' ? 'ko' : 'en';

	return (
		<header className="top-bar">
			<h1>
				{locale === 'en' ? 'Hannaru' : '한나루'}
				<span>{t('tagline')}</span>
			</h1>
			{siteName && <p className="site-name">{siteName}</p>}
			<p className="simulation" title={t('simulationNote')}>
				{t('simulation')}
			</p>
			<p className={`live-status ${status}`} role="status">
				{t(`status.${status}`)}
			</p>
			<Link href={asPath} locale={other} lang={other} hrefLang={other}>
				{t('language')}
			</Link>
		</header>
	);
};

export default TopBar;
