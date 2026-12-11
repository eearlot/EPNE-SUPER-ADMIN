import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import { PasswordRecoveryGate } from '@epne/shared'
import ErrorBoundary from './components/ErrorBoundary'

const root = ReactDOM.createRoot(document.getElementById('root')!)

function ConfigError({ message }: { message: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#eef0f2]">
      <div role="alert" className="max-w-lg bg-white rounded-2xl border border-[#fecaca] p-6">
        <h1 className="text-lg font-bold text-[#dc2626] mb-2">Cannot start the Super Admin</h1>
        <p className="text-sm text-[#141414] leading-relaxed">{message}</p>
      </div>
    </div>
  )
}

// The app module creates the Supabase client on import; a missing .env is shown as a clear message.
Promise.all([import('./App'), import('./lib/supabase')])
  .then(([{ default: App }, { supabase }]) =>
    root.render(
      <React.StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
        <PasswordRecoveryGate client={supabase} app="super-admin" />
      </React.StrictMode>,
    ),
  )
  .catch((e: unknown) => root.render(<ConfigError message={e instanceof Error ? e.message : String(e)} />))
