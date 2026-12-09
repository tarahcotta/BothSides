import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { BotIdClient } from 'botid/client'
import App from './App'
import './index.css'

const protectedRoutes = [
  {
    path: '/api/checkout',
    method: 'POST',
  },
]

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BotIdClient protect={protectedRoutes} />
    <App />
    <Analytics />
    <SpeedInsights />
  </React.StrictMode>,
)
