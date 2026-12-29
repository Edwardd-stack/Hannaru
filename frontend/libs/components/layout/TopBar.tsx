import type { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next/pages';

/** The same bar on every page. What depends on the login comes in as `children`. */
const TopBar = ({ children }: { children?: ReactNode }) => {
	const { t } = useTranslation();
	const { locale, asPath } = useRouter();
	const other = locale === 'en' ? 'ko' : 'en';

	return (
		<header className="top-bar">
			<h1>
				{locale === 'en' ? 'Hannaru' : '한나루'}
				<span>{t('tagline')}</span>
			</h1>
			<p className="simulation" title={t('simulationNote')}>
				{t('simulation')}
			</p>
			{children}
			<Link href={asPath} locale={other} lang={other} hrefLang={other}>
				{t('language')}
			</Link>
		</header>
	);
};

export default TopBar;
