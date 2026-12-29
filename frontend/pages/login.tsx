import type { FormEvent } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation } from '@apollo/client/react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useTranslation } from 'next-i18next/pages';
import { LOGIN } from '../apollo/user/mutation';
import { isUnauthenticated } from '../libs/errors';
import TopBar from '../libs/components/layout/TopBar';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const LoginPage = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const [login, { client, error, loading }] = useMutation(LOGIN);

	const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const input = { loginId: String(form.get('loginId')), memberPassword: String(form.get('memberPassword')) };
		try {
			await login({ variables: { input } });
		} catch {
			return; // `error` shows the reason.
		}
		await client.clearStore();
		await router.replace('/');
	};

	return (
		<div className="control-room">
			<Head>
				<title>{`${t('login.title')} · ${t('title')}`}</title>
			</Head>
			<TopBar />
			<main className="notice">
				<form className="login-form" onSubmit={(event) => void submit(event)}>
					<div>
						<h2>{t('login.title')}</h2>
						<p>{t('tagline')}</p>
					</div>
					<TextField
						name="loginId"
						label={t('login.id')}
						autoComplete="username"
						slotProps={{ htmlInput: { autoCapitalize: 'none', maxLength: 50 } }}
						required
					/>
					<TextField
						name="memberPassword"
						label={t('login.password')}
						type="password"
						autoComplete="current-password"
						slotProps={{ htmlInput: { maxLength: 200 } }}
						required
					/>
					{error && <Alert severity="error">{t(isUnauthenticated(error) ? 'login.wrong' : 'empty.error')}</Alert>}
					<Button type="submit" variant="contained" size="large" disabled={loading}>
						{t('login.submit')}
					</Button>
				</form>
			</main>
		</div>
	);
};

export default LoginPage;
