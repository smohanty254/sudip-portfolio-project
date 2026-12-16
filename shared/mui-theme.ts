import { createTheme } from '@mui/material/styles'

export const portfolioTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#8de7a8',
      light: '#b8f5c7',
      dark: '#58ba75',
      contrastText: '#092017',
    },
    secondary: {
      main: '#67c9d8',
      contrastText: '#08131a',
    },
    background: {
      default: '#08111c',
      paper: '#102033',
    },
    text: {
      primary: '#edf5fb',
      secondary: '#b9c8d6',
      disabled: '#71839a',
    },
    divider: 'rgba(169, 198, 224, 0.16)',
    error: { main: '#ff8e91' },
    warning: { main: '#ffc875' },
  },
  shape: {
    borderRadius: 8,
  },
  typography: {
    fontFamily: 'Manrope, "Segoe UI", Arial, sans-serif',
    button: {
      fontWeight: 700,
      textTransform: 'none',
      letterSpacing: 0,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        'html, body, #root': {
          minHeight: '100%',
        },
        body: {
          margin: 0,
          backgroundColor: '#08111c',
          letterSpacing: 0,
        },
        '*': {
          boxSizing: 'border-box',
        },
        '::selection': {
          color: '#092017',
          backgroundColor: '#8de7a8',
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          minHeight: 36,
          borderRadius: 8,
          paddingInline: 14,
          letterSpacing: 0,
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        size: 'small',
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: 'rgba(13, 25, 40, 0.78)',
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(169, 198, 224, 0.36)',
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderWidth: 1,
            borderColor: '#8de7a8',
          },
        },
        notchedOutline: {
          borderColor: 'rgba(169, 198, 224, 0.16)',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          letterSpacing: 0,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: '1px solid rgba(169, 198, 224, 0.16)',
        },
      },
    },
  },
})
