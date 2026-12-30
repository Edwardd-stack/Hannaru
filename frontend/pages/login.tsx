import type { FormEvent } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation } from '@apollo/client/react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useTranslation } from 'next-i18next/pages';
import { LOGIN } from '../apollo/user/mutation';
import { DEMO_LOGIN_ID, DEMO_PASSWORD } from '../libs/config';
import { loginErrorKey } from '../libs/errors';
import TopBar from '../libs/components/layout/TopBar';
import { getTranslations } from '../libs/i18n';

export const getStaticProps = getTranslations;

const LoginPage = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const [login, { client, error, loading }] = useMutation(LOGIN);

	const enter = async (loginId: string, memberPassword: string): Promise<void> => {
		try {
			await login({ variables: { input: { loginId, memberPassword } } });
		} catch {
			return; // `error` shows the reason.
		}
		await client.clearStore();
		await router.replace('/');
	};

	const submit = (event: FormEvent<HTMLFormElement>): void => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		void enter(String(form.get('loginId')), String(form.get('memberPassword')));
	};

	return (
		<div className="control-room">
			<Head>
				<title>{`${t('login.title')} · ${t('title')}`}</title>
			</Head>
			<TopBar />
			<main className="notice">
				<form className="login-form" onSubmit={submit}>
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
					{error && <Alert severity="error">{t(loginErrorKey(error))}</Alert>}
					<Button type="submit" variant="contained" size="large" disabled={loading}>
						{t('login.submit')}
					</Button>
					{DEMO_LOGIN_ID && DEMO_PASSWORD && (
						<div className="demo">
							<Button
								variant="outlined"
								size="large"
								fullWidth
								disabled={loading}
								onClick={() => void enter(DEMO_LOGIN_ID!, DEMO_PASSWORD!)}
							>
								{t('login.demo')}
							</Button>
							<p>{t('login.demoNote')}</p>
						</div>
					)}
				</form>
			</main>
		</div>
	);
};

export default LoginPage;
