import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fustat/index.css'
import '@fontsource/amiri-quran/arabic-400.css'
import './styles.css'
import './ui/tiles'
import { init } from './db/repo'
import { App, Broken } from './App'
const root = createRoot(document.getElementById('root')!)
init().then(() => root.render(<StrictMode><App /></StrictMode>), e => root.render(<Broken error={e as Error} />))
