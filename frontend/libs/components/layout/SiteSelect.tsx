import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next/pages';
import type { Site } from '../../types/site/site';

export const siteNameOf = (site: Site, locale?: string): string =>
	locale === 'en' ? site.siteNameEn : site.siteNameKo;

/** The chosen site stands in the address, so it survives a reload and can be shared as a link. */
const SiteSelect = ({ sites, site }: { sites: Site[]; site: Site }) => {
	const { t } = useTranslation();
	const { locale, push } = useRouter();
	if (sites.length === 1) return <p className="site-name">{siteNameOf(site, locale)}</p>;

	return (
		<select
			className="site-name"
			aria-label={t('site')}
			value={site.siteCode}
			onChange={({ target }) => void push({ query: { site: target.value } })}
		>
			{sites.map((option) => (
				<option key={option.id} value={option.siteCode}>
					{siteNameOf(option, locale)}
				</option>
			))}
		</select>
	);
};

export default SiteSelect;
