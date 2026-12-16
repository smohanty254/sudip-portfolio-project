import { CssBaseline, ThemeProvider } from '@mui/material'
import { createRoot } from 'react-dom/client'
import { portfolioTheme } from '../../shared/mui-theme'
import FormDesigner from './FormDesigner'

export function mount(element: HTMLElement): () => void {
  const root = createRoot(element)
  root.render(
    <ThemeProvider theme={portfolioTheme}>
      <CssBaseline />
      <FormDesigner />
    </ThemeProvider>,
  )
  return () => root.unmount()
}
