import { Head, Html, Main, NextScript, type DocumentContext, type DocumentProps } from 'next/document';
import {
	documentGetInitialProps,
	DocumentHeadTags,
	type DocumentHeadTagsProps,
} from '@mui/material-nextjs/v16-pagesRouter';

const Document = (props: DocumentProps & DocumentHeadTagsProps) => (
	<Html lang={props.locale ?? 'ko'}>
		<Head>
			<DocumentHeadTags {...props} />
		</Head>
		<body>
			<Main />
			<NextScript />
		</body>
	</Html>
);

Document.getInitialProps = (context: DocumentContext) => documentGetInitialProps(context);

export default Document;
