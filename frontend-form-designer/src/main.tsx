import { mount } from './mount'

const root = document.getElementById('root')
if (!root) throw new Error('Form designer root element was not found')
mount(root)
