import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/hanken-grotesk/index.css'
import '@fontsource/amiri-quran/arabic-400.css'
import '@fontsource/amiri/arabic-400.css'
import '@fontsource/amiri/arabic-700.css'
import './styles.css'
import { init } from './db/repo'
import { App, Broken } from './App'
const root = createRoot(document.getElementById('root')!)
init().then(() => root.render(<StrictMode><App /></StrictMode>), e => root.render(<Broken error={e as Error} />))
