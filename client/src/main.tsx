import { createRoot } from 'react-dom/client'
import { App } from './App.js'
import { startConnection } from './services/realtime.js'
import './styles.js'

startConnection()
createRoot(document.getElementById('root')!).render(<App />)
