import type { AppProps } from 'next/app';
import { useState } from 'react';
import { ApolloProvider } from '@apollo/client/react';
import { AppCacheProvider } from '@mui/material-nextjs/v16-pagesRouter';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { appWithTranslation } from 'next-i18next/pages';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { useApollo } from '../apollo/client';
import { tower } from '../scss/MaterialTheme';
import '../scss/app.scss';
import '../scss/pc/main.scss';

const App = (props: AppProps) => {
	const { Component, pageProps } = props;
	const [theme] = useState(() => createTheme(tower));
	const client = useApollo();

	return (
		<AppCacheProvider {...props}>
			<ApolloProvider client={client}>
				<ThemeProvider theme={theme}>
					<Component {...pageProps} />
				</ThemeProvider>
			</ApolloProvider>
		</AppCacheProvider>
	);
};

export default appWithTranslation(App);
