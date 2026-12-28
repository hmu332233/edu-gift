import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
if (themeColor && /^\/admin\/*$/.test(location.pathname)) {
  themeColor.content = '#F6F7F4'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
