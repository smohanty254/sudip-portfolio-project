import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'bootstrap/dist/css/bootstrap.min.css'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { portfolioTheme } from '../../shared/mui-theme'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={portfolioTheme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </StrictMode>,
)
