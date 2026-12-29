import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import type { useSession } from '../../hooks/useSession';

/** Stands in for the page while there is no site to show, and says why. */
const SessionNotice = ({ member, isLoggedOut, error, loading, refetch }: ReturnType<typeof useSession>) => {
	const { t } = useTranslation();

	return (
		<main className="notice" aria-busy={loading || isLoggedOut}>
			{error && !loading && !isLoggedOut && (
				<>
					<p>{t('empty.error')}</p>
					<Button variant="contained" onClick={() => void refetch().catch(() => undefined)}>
						{t('empty.retry')}
					</Button>
				</>
			)}
			{member && <p>{t('empty.site')}</p>}
		</main>
	);
};

export default SessionNotice;
