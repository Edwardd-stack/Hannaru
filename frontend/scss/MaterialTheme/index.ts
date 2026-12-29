import type { ThemeOptions } from '@mui/material/styles';

/** The MUI parts in the colours of `scss/variables.scss`. */
export const tower: ThemeOptions = {
	palette: {
		primary: { main: '#0B5FD8' },
		error: { main: '#CC2B2B' },
		text: { primary: '#10303B', secondary: '#53656D' },
	},
	typography: {
		fontFamily: "'Pretendard Variable', Pretendard, system-ui, sans-serif",
		button: { fontWeight: 600, textTransform: 'none' },
	},
	shape: { borderRadius: 8 },
	components: { MuiButton: { defaultProps: { disableElevation: true } } },
};
