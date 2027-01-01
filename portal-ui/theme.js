import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: {
    primary: { main: '#002349', dark: '#00182F' },
    error: { main: '#b42318' },
    text: { primary: '#002349', secondary: '#4A5D73' },
    divider: '#D5DEE8',
  },
  shape: { borderRadius: 10 },
  typography: { fontFamily: '"Plus Jakarta Sans Variable", "Segoe UI", sans-serif', fontSize: 14 },
  transitions: { duration: { enteringScreen: 200, leavingScreen: 150 } },
  components: {
    MuiBackdrop: { styleOverrides: { root: { backgroundColor: 'rgb(0 35 73 / 0.42)' }, invisible: { backgroundColor: 'transparent' } } },
    MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: '#002349', fontSize: 12, fontWeight: 500, padding: '6px 9px' } } },
    MuiMenuItem: { styleOverrides: { root: { fontSize: 13.5, gap: 10, minHeight: 38 } } },
  },
})
