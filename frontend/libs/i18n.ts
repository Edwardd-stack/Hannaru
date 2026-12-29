import type { GetStaticProps } from 'next';
import { serverSideTranslations } from 'next-i18next/pages/serverSideTranslations';

/** Every page exports this as `getStaticProps`. */
export const getTranslations: GetStaticProps = async ({ locale }) => ({
	props: await serverSideTranslations(locale ?? 'ko', ['common']),
});
