import { useEffect, useMemo, useState } from 'react';
import { signInToApp, signOutOfApp, watchAppSession, type AppAccess } from '@epne/shared';
import Logo from './components/Logo';
import Dashboard from './pages/Dashboard';
import Organizations from './pages/Organizations';
import OrganizationDetail from './pages/OrganizationDetail';
import Products from './pages/Products';
import Orders from './pages/Orders';
import Payments from './pages/Payments';
import Transactions from './pages/Transactions';
import Inventory from './pages/Inventory';
import Reports from './pages/Reports';
import Analytics from './pages/Analytics';
import Users from './pages/Users';
import Customers from './pages/Customers';
import Suppliers from './pages/Suppliers';
import Settings from './pages/Settings';
import OrganizationAccounts from './pages/OrganizationAccounts';
import ActivityLogPage from './pages/ActivityLog';
import { DataProvider, useData } from './lib/DataContext';
import { relative } from './lib/format';
import { RouterProvider, useNav } from './lib/router';
import { supabase } from './lib/supabase';
import { Toasts } from './components/ui';
import ErrorBoundary from './components/ErrorBoundary';
import type { OrgFilter } from './lib/types';

type NavItem = { path: string; label: string; icon: string };
const navItems: NavItem[] = [
  { path: '/', label: 'Dashboard', icon: '⊞' },
  { path: '/organizations', label: 'Organizations', icon: '◉' },
  { path: '/products', label: 'Products', icon: '▣' },
  { path: '/orders', label: 'Orders', icon: '☰' },
  { path: '/payments', label: 'Payments', icon: '₱' },
  { path: '/transactions', label: 'All Transactions', icon: '⇄' },
  { path: '/inventory', label: 'Inventory', icon: '▦' },
  { path: '/customers', label: 'Customers', icon: '◈' },
  { path: '/suppliers', label: 'Suppliers', icon: '◇' },
  { path: '/reports', label: 'Reports', icon: '◧' },
  { path: '/analytics', label: 'Analytics', icon: '◔' },
  { path: '/users', label: 'Users & Staff', icon: '◎' },
  { path: '/organization-accounts', label: 'Organization Accounts', icon: '▤' },
  { path: '/activity', label: 'Activity Log', icon: '≣' },
  { path: '/settings', label: 'Settings', icon: '◌' },
];

const APP_OPTS = { app: 'super-admin' as const };

function Spinner() {
  return (
    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.3" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function LoginPage({ onLogin, notice }: { onLogin: (a: AppAccess) => void; notice: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(notice);
  const [loading, setLoading] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const access = await signInToApp(supabase, email, password, APP_OPTS);
      setSuccess(true);
      setTimeout(() => onLogin(access), 500);
    } catch (err) {
      setShakeKey((k) => k + 1);
      setError(err instanceof Error ? err.message : 'Sign-in failed');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Brand panel */}
      <div className="hidden lg:flex lg:w-[45%] bg-[#141414] flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 fx-blueprint" />
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#f7931e] opacity-[0.09] blur-3xl fx-drift" />
        <div className="absolute -bottom-32 -left-32 w-[28rem] h-[28rem] rounded-full bg-[#a8870f] opacity-[0.08] blur-3xl fx-drift-slow" />
        <svg aria-hidden className="absolute -right-40 top-1/2 -translate-y-1/2 w-[34rem] h-[34rem] fx-spin-slow opacity-60" viewBox="0 0 200 200" fill="none">
          <circle cx="100" cy="100" r="96" stroke="#f7931e" strokeOpacity=".14" strokeDasharray="2 6" />
          <circle cx="100" cy="100" r="78" stroke="#f7931e" strokeOpacity=".10" />
          <path d="M40 100a60 60 0 0 1 120 0" stroke="#f7931e" strokeOpacity=".35" strokeWidth="1.5" strokeLinecap="round" className="fx-draw" />
        </svg>

        <div className="relative flex items-start justify-between fx-rise">
          <div className="relative group">
            <div className="absolute -inset-3 rounded-3xl bg-[#f7931e]/20 blur-xl opacity-60 group-hover:opacity-100 transition-opacity" />
            <div className="relative bg-white rounded-2xl p-3 shadow-[0_20px_40px_-20px_rgba(247,147,30,.6)] ring-1 ring-white/10 rotate-[-2deg] group-hover:rotate-0 transition-transform duration-500">
              <Logo variant="full" />
            </div>
          </div>
          <div className="text-right font-mono text-[10px] leading-relaxed text-[#6b7178] tracking-widest">
            <p className="text-[#f7931e]">● SECURE</p>
            <p>SUPER ADMIN PORTAL</p>
            <p>v2.0 · PH</p>
          </div>
        </div>

        <div className="relative space-y-7">
          <div className="fx-rise fx-d2">
            <p className="flex items-center gap-3 font-mono text-[11px] tracking-[0.25em] text-[#f7931e] mb-4">
              <span className="h-px w-8 bg-[#f7931e] fx-grow-x" /> THREE UNITS · ONE VIEW
            </p>
            <h2 className="text-[2.6rem] font-bold text-white leading-[1.05] tracking-tight">
              Super Admin<br /><span className="fx-gradient-text">Portal.</span>
            </h2>
            <p className="text-[#9ba3af] mt-4 leading-relaxed text-sm max-w-md">
              Consolidated view across all three EPNE business units. Monitor sales, inventory, staff, and transactions in one place.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 fx-stagger">
            {[['BCD', 'Plumbing Supplies'], ['TLS', 'Steel Products'], ['SLY', 'Electrical and Lights']].map(([code, name]) => (
              <div key={code} className="border border-[#2a2a2a] rounded-xl p-3">
                <p className="text-white text-xs font-bold tracking-wide">{code}</p>
                <p className="text-[#6b7178] text-[10px]">{name}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative fx-fade fx-d5 space-y-3">
          <div aria-hidden className="h-1.5 rounded-full fx-hazard opacity-70" />
          <p className="text-[#4b5057] text-[10px] font-mono">© {new Date().getFullYear()} EPNE Hardware Corporation. All rights reserved.</p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex-1 flex items-center justify-center p-8 bg-[#eef0f2]">
        <div className={`w-full max-w-sm transition-all duration-500 ${success ? 'opacity-0 scale-95 blur-sm' : ''}`}>
          <div className="lg:hidden mb-8"><Logo variant="sidebar" /></div>
          <div key={shakeKey} className={`bg-white rounded-2xl border border-[#e0e3e7] p-8 shadow-sm fx-rise fx-d1 ${shakeKey ? 'fx-shake' : ''}`}>
            <h1 className="text-xl font-bold text-[#141414] mb-1">Sign in</h1>
            <p className="text-sm text-[#6b7178] mb-6">Super Admin portal access only.</p>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="fx-field">
                <label htmlFor="sa-email" className="text-xs font-semibold text-[#6b7178] uppercase tracking-wide block mb-1">Email</label>
                <input id="sa-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" required autoComplete="email"
                  className="w-full px-3 py-2.5 rounded-lg border border-[#e0e3e7] text-sm focus:outline-none focus:ring-2 focus:ring-[#f7931e] focus:border-transparent" />
              </div>
              <div className="fx-field">
                <label htmlFor="sa-password" className="text-xs font-semibold text-[#6b7178] uppercase tracking-wide block mb-1">Password</label>
                <div className="relative">
                  <input id="sa-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required autoComplete="current-password"
                    className="w-full pl-3 pr-11 py-2.5 rounded-lg border border-[#e0e3e7] text-sm focus:outline-none focus:ring-2 focus:ring-[#f7931e] focus:border-transparent" />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-[#6b7178] hover:text-[#141414] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f7931e] rounded-r-lg transition-colors cursor-pointer">
                    {showPassword ? (
                      <svg aria-hidden="true" className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m3 3 18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 4.2A10.5 10.5 0 0 1 12 4c5.5 0 9.5 6 9.5 6a18.8 18.8 0 0 1-2.2 2.8" /><path d="M6.6 6.6C4.1 8.1 2.5 10 2.5 10S6.5 16 12 16c1 0 2-.2 2.9-.5" />
                      </svg>
                    ) : (
                      <svg aria-hidden="true" className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2.5 12S6.5 6 12 6s9.5 6 9.5 6-4 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
              {error && <div role="alert" className="fx-pop bg-[#fee2e2] border border-[#fecaca] rounded-lg px-3 py-2.5 text-xs text-[#dc2626] font-medium">{error}</div>}
              <button type="submit" disabled={loading || !email || !password}
                className="w-full bg-[#f7931e] hover:bg-[#e07d0a] disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-all active:scale-[.98] cursor-pointer fx-shine flex items-center justify-center gap-2">
                {loading ? <Spinner /> : success ? '✓ Welcome back' : 'Sign In'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

function matchRoute(path: string) {
  const m = path.match(/^\/organizations\/([a-z-]+)$/);
  if (m) return { page: '/organizations', slug: m[1] };
  return { page: navItems.some((n) => n.path === path) ? path : '/', slug: null as string | null };
}

function NotificationBell() {
  const { activity, summaries, restockAlerts, dismissRestockAlert } = useData();
  const [open, setOpen] = useState(false);
  const alerts = useMemo(() => activity.filter((a) => a.severity !== 'info').slice(0, 8), [activity]);
  const lowStock = summaries.reduce((s, o) => s + o.low_stock_count + o.out_of_stock_count, 0);
  const count = restockAlerts.length + alerts.length + (lowStock > 0 ? 1 : 0);
  const { go } = useNav();
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label={`Notifications (${count})`} aria-expanded={open}
        className="relative w-8 h-8 rounded-lg border border-[#e0e3e7] flex items-center justify-center text-[#6b7178] hover:text-[#f7931e] cursor-pointer">
        🔔
        {count > 0 && <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#dc2626] text-white text-[9px] font-bold flex items-center justify-center">{count}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-[#e0e3e7] shadow-xl z-40 fx-pop">
          <div className="px-4 py-3 border-b border-[#e0e3e7] text-xs font-bold uppercase tracking-widest text-[#6b7178]">Notifications</div>
          <div className="max-h-80 overflow-y-auto">
            {restockAlerts.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setOpen(false);
                  dismissRestockAlert(r.id);
                  go(`/inventory?org=${encodeURIComponent(r.org)}&productId=${encodeURIComponent(r.product_id || '')}&sku=${encodeURIComponent(r.sku || '')}&productName=${encodeURIComponent(r.product_name || '')}`);
                }}
                className="w-full text-left px-4 py-3 border-b border-[#f0f1f3] bg-[#fffaf5] hover:bg-[#fff7ed] cursor-pointer"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-[#ea580c]">Restock · {r.org}</p>
                <p className="text-sm font-semibold text-[#141414]">{r.product_name} ({r.requested_qty})</p>
                <p className="text-[11px] font-semibold text-[#f7931e] mt-0.5">Inspect Inventory →</p>
              </button>
            ))}
            {lowStock > 0 && (
              <button onClick={() => { setOpen(false); go('/inventory'); }} className="w-full text-left px-4 py-3 border-b border-[#f0f1f3] hover:bg-[#fafbfc] cursor-pointer">
                <p className="text-sm text-[#d97706] font-semibold">▲ {lowStock} product{lowStock === 1 ? '' : 's'} low or out of stock</p>
              </button>
            )}
            {alerts.map((a) => (
              <button key={a.id} onClick={() => { setOpen(false); go('/activity'); }} className="w-full text-left px-4 py-3 border-b border-[#f0f1f3] hover:bg-[#fafbfc] cursor-pointer">
                <p className={`text-sm ${a.severity === 'critical' ? 'text-[#dc2626]' : 'text-[#d97706]'}`}>{a.summary}</p>
                <p className="text-[10px] font-mono text-[#9ba3af] mt-0.5">{a.user_name || 'System'} · {relative(a.created_at)}</p>
              </button>
            ))}
            {count === 0 && <p className="px-4 py-6 text-sm text-[#6b7178] text-center">No warnings.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminShell({ access, onLogout }: { access: AppAccess; onLogout: () => void }) {
  const { organizations, realtime, lastSync, state, refresh } = useData();
  const { path, query, go, setQuery } = useNav();
  const route = matchRoute(path);
  const orgFilter = (query.get('org') ?? 'all') as OrgFilter;
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('epne-theme');
      return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('epne-theme', dark ? 'dark' : 'light'); } catch { /* preference only */ }
  }, [dark]);

  const anyError = Object.values(state).some((s) => s.error);
  const navigate = (to: string) => { go(to + (orgFilter !== 'all' ? `?org=${orgFilter}` : '')); setMobileOpen(false); };
  const viewOrg = route.slug ? organizations.find((o) => o.slug === route.slug) : null;

  function renderPage() {
    switch (route.page) {
      case '/': return <Dashboard orgFilter={orgFilter} />;
      case '/organizations': return route.slug ? <OrganizationDetail slug={route.slug} /> : <Organizations />;
      case '/products': return <Products orgFilter={orgFilter} />;
      case '/orders': return <Orders orgFilter={orgFilter} />;
      case '/payments': return <Payments orgFilter={orgFilter} />;
      case '/transactions': return <Transactions orgFilter={orgFilter} />;
      case '/inventory': return <Inventory orgFilter={orgFilter} />;
      case '/customers': return <Customers orgFilter={orgFilter} />;
      case '/suppliers': return <Suppliers orgFilter={orgFilter} />;
      case '/reports': return <Reports orgFilter={orgFilter} />;
      case '/analytics': return <Analytics orgFilter={orgFilter} />;
      case '/users': return <Users orgFilter={orgFilter} />;
      case '/organization-accounts': return <OrganizationAccounts />;
      case '/activity': return <ActivityLogPage orgFilter={orgFilter} />;
      case '/settings': return <Settings access={access} />;
      default: return <Dashboard orgFilter={orgFilter} />;
    }
  }
  const label = navItems.find((n) => n.path === route.page)?.label ?? 'Dashboard';
  const initial = (access.profile.full_name || access.profile.email || 'S').charAt(0).toUpperCase();

  const NavList = () => (
    <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto sidebar-scrollbar" aria-label="Main">
      {navItems.map((item) => (
        <button key={item.path} onClick={() => navigate(item.path)} aria-current={route.page === item.path ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer text-left ${
            route.page === item.path ? 'bg-[#f7931e] text-white shadow-[0_6px_18px_-8px_#f7931e] fx-nav-active' : 'text-[#6b7178] hover:bg-[#1e1e1e] hover:text-white hover:translate-x-0.5'
          }`}>
          <span className="text-base w-5 text-center shrink-0" aria-hidden>{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#eef0f2] fx-fade">
      <aside className="hidden md:flex bg-[#141414] flex-col h-screen w-60 border-r border-[#1e1e1e] shrink-0">
        <div className="p-5 border-b border-[#1e1e1e]"><Logo /></div>
        <NavList />
        <div className="p-4 border-t border-[#1e1e1e]">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-[#f7931e] flex items-center justify-center text-white font-bold text-sm shrink-0">{initial}</div>
            <div className="min-w-0">
              <p className="text-white text-xs font-semibold truncate">{access.profile.full_name || access.profile.email}</p>
              <p className="text-[#6b7178] text-[10px] font-mono truncate">SUPER ADMIN</p>
            </div>
          </div>
          <button onClick={onLogout} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#6b7178] hover:bg-[#1e1e1e] hover:text-[#dc2626] transition-colors cursor-pointer font-medium">⏻ Sign Out</button>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative bg-[#141414] flex flex-col h-full w-64">
            <div className="p-5 border-b border-[#1e1e1e] flex items-center justify-between"><Logo /><button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="text-white text-lg cursor-pointer">✕</button></div>
            <NavList />
            <div className="p-4 border-t border-[#1e1e1e]"><button onClick={onLogout} className="text-xs text-[#9ba3af] cursor-pointer">⏻ Sign Out</button></div>
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <header className="bg-white border-b border-[#e0e3e7] px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 shrink-0">
          <button className="md:hidden w-8 h-8 rounded-lg border border-[#e0e3e7] cursor-pointer" onClick={() => setMobileOpen(true)} aria-label="Open menu">☰</button>
          <h2 className="font-bold text-[#141414] text-base flex-1 min-w-0 truncate">
            {label}{viewOrg && <span className="text-[#6b7178] font-medium"> / {viewOrg.name}</span>}
          </h2>
          <div className="flex items-center gap-2">
            <label htmlFor="org-filter" className="text-xs text-[#6b7178] hidden sm:block font-medium">Organization:</label>
            <select id="org-filter" value={orgFilter} onChange={(e) => setQuery('org', e.target.value === 'all' ? null : e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#e0e3e7] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#f7931e] cursor-pointer bg-white">
              <option value="all">All Organizations</option>
              {organizations.map((o) => <option key={o.id} value={o.slug}>{o.name}</option>)}
            </select>
          </div>
          <button onClick={() => refresh()} className="flex items-center gap-2 cursor-pointer" title={`Realtime: ${realtime}. Last successful fetch ${relative(lastSync)}. Click to refresh now.`}>
            <span className={`w-2 h-2 rounded-full ${anyError ? 'bg-[#dc2626]' : realtime === 'live' ? 'bg-[#16a34a] fx-pulse' : realtime === 'connecting' ? 'bg-[#f7931e] animate-pulse' : 'bg-[#d97706]'}`} />
            <span className="text-xs text-[#6b7178] font-mono hidden sm:block">
              {anyError ? 'Connection problem' : realtime === 'live' ? 'Live' : realtime === 'connecting' ? 'Connecting…' : 'Realtime offline'} · {relative(lastSync)}
            </span>
          </button>
          <NotificationBell />
          <button onClick={() => setDark((d) => !d)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-8 h-8 rounded-lg border border-[#e0e3e7] flex items-center justify-center text-[#6b7178] hover:text-[#f7931e] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7931e]">
            {dark ? '☀' : '☾'}
          </button>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6">
          <div key={path} className="fx-rise"><ErrorBoundary key={path}>{renderPage()}</ErrorBoundary></div>
        </main>
      </div>
      <Toasts />
      <RestockSidePopups />
    </div>
  );
}

function RestockSidePopups() {
  const { restockAlerts, dismissRestockAlert } = useData();
  const { go } = useNav();
  if (restockAlerts.length === 0) return null;
  return (
    <aside aria-label="Restock Request Notifications" className="fixed top-20 right-4 z-[65] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2.5">
      {restockAlerts.map((a) => (
        <div
          key={a.id}
          className="fx-rise rounded-2xl border border-[#fed7aa] bg-white p-4 shadow-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff7ed] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ea580c]">
              Restock Request · {a.org}
            </span>
            <button
              type="button"
              onClick={() => dismissRestockAlert(a.id)}
              aria-label="Dismiss notification"
              className="text-xs text-[#6b7178] hover:text-[#141414] cursor-pointer"
            >
              ✕
            </button>
          </div>
          <p className="mt-2 text-sm font-bold text-[#141414]">{a.product_name}</p>
          {a.sku && <p className="text-[11px] font-mono text-[#6b7178]">SKU: {a.sku}</p>}
          <p className="mt-0.5 text-xs text-[#6b7178]">
            Qty: <b className="text-[#141414]">{a.requested_qty}</b> · Priority: <b>{a.priority}</b> · {relative(a.created_at)}
          </p>
          {a.note && <p className="mt-1 text-xs text-[#6b7178] line-clamp-2">{a.note}</p>}
          <button
            type="button"
            onClick={() => {
              dismissRestockAlert(a.id);
              go(`/inventory?org=${encodeURIComponent(a.org)}&productId=${encodeURIComponent(a.product_id || '')}&sku=${encodeURIComponent(a.sku || '')}&productName=${encodeURIComponent(a.product_name || '')}`);
            }}
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-[#f7931e] hover:underline cursor-pointer"
          >
            Inspect Inventory →
          </button>
        </div>
      ))}
    </aside>
  );
}

function AuthGate() {
  const [access, setAccess] = useState<AppAccess | null>(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState('');
  const { path, go } = useNav();

  useEffect(() => {
    return watchAppSession(supabase, APP_OPTS, (a, info) => {
      setAccess(a);
      setChecking(false);
      if (!a && info.expired) setNotice('Your session expired. Please sign in again.');
      else if (!a && info.error) setNotice(info.error);
    });
  }, []);

  useEffect(() => {
    if (checking) return;
    if (!access && path !== '/login') go('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search), { replace: true });
    if (access && path === '/login') {
      const next = new URLSearchParams(window.location.search).get('next');
      go(next && next.startsWith('/') && !next.startsWith('/login') ? next : '/', { replace: true });
    }
  }, [access, checking, path, go]);

  if (checking) {
    return <div className="min-h-screen flex items-center justify-center gap-3 text-sm text-[#6b7178]"><Spinner /> Checking your session…</div>;
  }
  if (!access) return <LoginPage key={notice} notice={notice} onLogin={(a) => { setNotice(''); setAccess(a); }} />;
  return (
    <DataProvider>
      <AdminShell access={access} onLogout={async () => { await signOutOfApp(supabase, 'super-admin'); setAccess(null); }} />
    </DataProvider>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AuthGate />
    </RouterProvider>
  );
}
