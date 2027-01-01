import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: {
    primary: { main: '#F6226A', dark: '#D41858' },
    error: { main: '#b42318' },
    text: { primary: '#011C3D', secondary: '#4d6478' },
    divider: '#d7e3ec',
  },
  shape: { borderRadius: 10 },
  typography: { fontFamily: '"Plus Jakarta Sans Variable", "Segoe UI", sans-serif', fontSize: 14 },
  transitions: { duration: { enteringScreen: 200, leavingScreen: 150 } },
  components: {
    MuiBackdrop: { styleOverrides: { root: { backgroundColor: 'rgb(1 28 61 / 0.42)' }, invisible: { backgroundColor: 'transparent' } } },
    MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: '#F6226A', fontSize: 12, fontWeight: 500, padding: '6px 9px' } } },
    MuiMenuItem: { styleOverrides: { root: { fontSize: 13.5, gap: 10, minHeight: 38 } } },
  },
})
