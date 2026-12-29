import type { ThemeOptions } from '@mui/material/styles';

/** The MUI parts in the colours of `scss/variables.scss`. */
export const chart: ThemeOptions = {
	palette: {
		primary: { main: '#A3195B' },
		text: { primary: '#1D2A33', secondary: '#55646E' },
		background: { default: '#FBFAF4', paper: '#FBFAF4' },
	},
	typography: { fontFamily: "'Pretendard Variable', Pretendard, system-ui, sans-serif" },
	shape: { borderRadius: 2 },
};
