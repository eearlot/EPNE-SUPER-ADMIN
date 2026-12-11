import { type ReactNode } from 'react';

// ── StatusBadge ──────────────────────────────────────────────────────────────

type BadgeVariant = 'green' | 'amber' | 'red' | 'blue' | 'gray';

const badgeStyles: Record<BadgeVariant, string> = {
  green: 'bg-[#dcfce7] text-[#16a34a] border border-[#bbf7d0]',
  amber: 'bg-[#fef3c7] text-[#d97706] border border-[#fde68a]',
  red:   'bg-[#fee2e2] text-[#dc2626] border border-[#fecaca]',
  blue:  'bg-[#dbeafe] text-[#2563eb] border border-[#bfdbfe]',
  gray:  'bg-[#f3f4f6] text-[#6b7280] border border-[#e5e7eb]',
};

export type { BadgeVariant };

export function StatusBadge({ variant, label }: { variant: BadgeVariant; label: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold font-mono tracking-wide ${badgeStyles[variant]}`}>
      {label}
    </span>
  );
}

// ── PageHeader ────────────────────────────────────────────────────────────────

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-[#141414] leading-tight">{title}</h1>
        {subtitle && <p className="text-sm text-[#6b7178] mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ── KPI Card ──────────────────────────────────────────────────────────────────

export function KpiCard({
  label, value, sub, change, changeDir, icon, onClick,
}: {
  label: string; value: string; sub?: string; change?: string; changeDir?: 'up' | 'down' | 'neutral'; icon?: ReactNode; onClick?: () => void;
}) {
  const changeColor = changeDir === 'up' ? 'text-[#16a34a]' : changeDir === 'down' ? 'text-[#dc2626]' : 'text-[#6b7178]';
  const changeIcon = changeDir === 'up' ? '↑' : changeDir === 'down' ? '↓' : '→';
  const content = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-widest text-[#6b7178]">{label}</span>
        {icon && <div className="w-8 h-8 rounded-lg bg-[#fff7ed] flex items-center justify-center text-[#f7931e]">{icon}</div>}
      </div>
      <div>
        <div className="text-2xl font-bold text-[#141414] font-mono">{value}</div>
        {sub && <div className="text-xs text-[#6b7178] mt-0.5">{sub}</div>}
      </div>
      <div className="flex items-end justify-between gap-3">
        {change && (
          <div className={`text-xs font-medium ${changeColor}`}>
            {changeIcon} {change} vs last period
          </div>
        )}
        {onClick && <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-[#f7931e]">View details →</span>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`View ${label} details`}
        className="bg-white rounded-xl border border-[#e0e3e7] p-5 flex flex-col gap-3 fx-lift text-left cursor-pointer transition-all hover:border-[#f7931e]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7931e] focus-visible:ring-offset-2"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-[#e0e3e7] p-5 flex flex-col gap-3 fx-lift">
      {content}
    </div>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────────

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white rounded-xl border border-[#e0e3e7] ${className}`}>
      {children}
    </div>
  );
}

// ── Button ────────────────────────────────────────────────────────────────────

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const btnStyles: Record<BtnVariant, string> = {
  primary:   'bg-[#f7931e] hover:bg-[#e07d0a] text-white font-semibold shadow-sm fx-shine',
  secondary: 'bg-white hover:bg-[#f9fafb] text-[#141414] border border-[#e0e3e7] font-medium',
  ghost:     'bg-transparent hover:bg-[#f3f4f6] text-[#6b7178] font-medium',
  danger:    'bg-[#fee2e2] hover:bg-[#fecaca] text-[#dc2626] font-semibold border border-[#fecaca]',
};

export function Btn({
  children, variant = 'secondary', onClick, size = 'md', disabled, type = 'button', title,
}: {
  children: ReactNode; variant?: BtnVariant; onClick?: () => void; size?: 'sm' | 'md'; disabled?: boolean; type?: 'button' | 'submit'; title?: string;
}) {
  const sizeClass = size === 'sm' ? 'px-3 py-1.5 text-xs rounded-lg' : 'px-4 py-2 text-sm rounded-lg';
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center gap-1.5 transition-all active:scale-[.97] cursor-pointer ${sizeClass} ${btnStyles[variant]} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      {children}
    </button>
  );
}

// ── Input ─────────────────────────────────────────────────────────────────────

export function Input({
  label, value, onChange, placeholder, type = 'text', required, readOnly, disabled, error, min, step,
}: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; required?: boolean; readOnly?: boolean; disabled?: boolean;
  error?: string; min?: string; step?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs font-semibold text-[#6b7178] uppercase tracking-wide">{label}{required && <span className="text-red-500 ml-0.5">*</span>}</label>}
      <input
        aria-label={label ?? placeholder}
        aria-invalid={error ? true : undefined}
        min={min}
        step={step}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        disabled={disabled}
        className={`w-full px-3 py-2 rounded-lg border ${error ? 'border-[#dc2626]' : 'border-[#e0e3e7]'} text-sm text-[#141414] bg-white focus:outline-none focus:ring-2 focus:ring-[#f7931e] focus:border-transparent placeholder:text-[#9ba3af] transition ${readOnly || disabled ? 'bg-[#f3f4f6] text-[#6b7178] font-mono cursor-not-allowed' : ''}`}
      />
      {error && <p className="text-[11px] text-[#dc2626]">{error}</p>}
    </div>
  );
}

// ── Select ────────────────────────────────────────────────────────────────────

export function Select({
  label, value, onChange, options, disabled,
}: {
  label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs font-semibold text-[#6b7178] uppercase tracking-wide">{label}</label>}
      <select
        aria-label={label}
        disabled={disabled}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-[#e0e3e7] text-sm text-[#141414] bg-white focus:outline-none focus:ring-2 focus:ring-[#f7931e] focus:border-transparent transition cursor-pointer"
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// ── EmptyState ────────────────────────────────────────────────────────────────

export function EmptyState({ message, icon }: { message: string; icon?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {icon && <div className="text-4xl mb-3">{icon}</div>}
      <p className="text-[#6b7178] text-sm">{message}</p>
    </div>
  );
}

// ── ConfirmDialog ─────────────────────────────────────────────────────────────

export function ConfirmDialog({
  open, title, message, confirmLabel = 'Confirm', variant = 'danger',
  onConfirm, onCancel,
}: {
  open: boolean; title: string; message: string; confirmLabel?: string; variant?: BtnVariant;
  onConfirm: () => void; onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm fx-fade p-4 sm:p-6" onClick={onCancel}>
      <div className="flex min-h-full items-start sm:items-center justify-center">
        <div className="relative fx-pop bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md border border-[#e0e3e7] my-4" onClick={(e) => e.stopPropagation()}>
          <h3 className="text-base font-bold text-[#141414] mb-2">{title}</h3>
          <p className="text-sm text-[#6b7178] mb-6 leading-relaxed">{message}</p>
          <div className="flex gap-2 justify-end">
            <Btn variant="secondary" onClick={onCancel}>Cancel</Btn>
            <Btn variant={variant} onClick={onConfirm}>{confirmLabel}</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Modal ──────────────────────────────────────────────────────────────────────

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm fx-fade p-4 sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="flex min-h-full items-start sm:items-center justify-center">
        <div className={`relative fx-pop bg-white rounded-2xl shadow-2xl w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} border border-[#e0e3e7] my-4`} onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between p-5 border-b border-[#e0e3e7]">
            <h3 className="text-base font-bold text-[#141414]">{title}</h3>
            <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg hover:bg-[#f3f4f6] flex items-center justify-center text-[#6b7178] transition cursor-pointer">✕</button>
          </div>
          <div className="p-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

// ── Table ──────────────────────────────────────────────────────────────────────

export function Table({ headers, rows, emptyMessage = 'No records found' }: {
  headers: string[]; rows: ReactNode[][]; emptyMessage?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max">
        <thead>
          <tr className="border-b border-[#e0e3e7]">
            {headers.map(h => (
              <th key={h} className="text-left py-3 px-4 text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={headers.length}><EmptyState message={emptyMessage} icon="📋" /></td></tr>
          ) : rows.map((row, i) => (
            <tr key={i} style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} className="fx-row border-b border-[#f0f1f3] hover:bg-[#fafbfc] transition-colors">
              {row.map((cell, j) => (
                <td key={j} className="py-3 px-4 text-sm text-[#141414]">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── OrgBadge ──────────────────────────────────────────────────────────────────

const orgColors: Record<string, string> = {
  plumbing: 'bg-orange-50 text-orange-700 border-orange-200',
  steel: 'bg-blue-50 text-blue-700 border-blue-200',
  electrical: 'bg-yellow-50 text-yellow-800 border-yellow-200',
};
const orgCodes: Record<string, string> = { plumbing: 'BCD', steel: 'TLS', electrical: 'SLY' };

/** Short coloured tag for an organization (slug: plumbing | steel | electrical). */
export function OrgBadge({ slug, name }: { slug: string; name?: string }) {
  const cls = orgColors[slug] || 'bg-gray-50 text-gray-600 border-gray-200';
  return (
    <span title={name} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold font-mono border ${cls}`}>
      {orgCodes[slug] || slug}
    </span>
  );
}
