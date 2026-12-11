import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

/** Minimal History-API router: real URLs, refresh, back/forward and direct links all work. */
type Nav = { path: string; query: URLSearchParams; go: (to: string, opts?: { replace?: boolean }) => void; setQuery: (key: string, value: string | null) => void }
const NavCtx = createContext<Nav | null>(null)

const read = () => ({ path: window.location.pathname.replace(/\/+$/, '') || '/', query: new URLSearchParams(window.location.search) })

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState(read)
  useEffect(() => {
    const on = () => setLoc(read())
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  const go = useCallback((to: string, opts?: { replace?: boolean }) => {
    if (to === window.location.pathname + window.location.search) return
    if (opts?.replace) window.history.replaceState(null, '', to)
    else window.history.pushState(null, '', to)
    setLoc(read())
  }, [])
  const setQuery = useCallback((key: string, value: string | null) => {
    const q = new URLSearchParams(window.location.search)
    if (value === null || value === '') q.delete(key)
    else q.set(key, value)
    const qs = q.toString()
    window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''))
    setLoc(read())
  }, [])
  return <NavCtx.Provider value={{ ...loc, go, setQuery }}>{children}</NavCtx.Provider>
}

export function useNav(): Nav {
  const ctx = useContext(NavCtx)
  if (!ctx) throw new Error('useNav must be used inside RouterProvider')
  return ctx
}
