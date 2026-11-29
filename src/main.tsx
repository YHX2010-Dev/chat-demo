// 字体使用可变字体包（@fontsource-variable/*）：一个文件覆盖 100-900 全部字重，
// 比按字重引入静态包小得多——中文从 4 个字重各一套分片（9.3MB）降到一套分片（4.3MB）。
// 字体族名带 "Variable" 后缀，见 theme.css 的 --dsw-font-family。
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/noto-sans-sc/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import { createRoot } from 'react-dom/client'
import { App } from './app/App.js'
import { registerServiceWorker } from './app/serviceWorker.js'
import { setupTheme } from './app/theme.js'
import { ensureKatex } from './services/markdown/katex.js'
import './app/theme.css'
import './app/global.css'

ensureKatex()
setupTheme()
registerServiceWorker()

createRoot(document.getElementById('root') as HTMLElement).render(<App />)
