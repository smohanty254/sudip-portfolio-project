import { createRoot } from 'react-dom/client'
import FormDesigner from './FormDesigner'

export function mount(element: HTMLElement): () => void {
  const root = createRoot(element)
  root.render(<FormDesigner />)
  return () => root.unmount()
}
