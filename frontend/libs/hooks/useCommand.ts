import { useState } from 'react';
import { useTranslation } from 'next-i18next/pages';
import { codeOf } from '../errors';

/** Runs a command and keeps the translation key of the reason when the API refuses it. */
export const useCommand = () => {
	const { i18n } = useTranslation();
	const [refusal, setRefusal] = useState<string | null>(null);

	const run = async (command: () => Promise<unknown>): Promise<void> => {
		setRefusal(null);
		try {
			await command();
		} catch (error) {
			const code = codeOf(error);
			setRefusal(code && i18n.exists(`refusal.${code}`) ? `refusal.${code}` : 'refusal.other');
		}
	};

	return { run, refusal, clearRefusal: () => setRefusal(null) };
};
