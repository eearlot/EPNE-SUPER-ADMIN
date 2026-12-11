import { useMemo, useState } from 'react';
import { PageHeader, Card, Btn, Modal, Input, Select, ConfirmDialog, OrgBadge, StatusBadge } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, FilterSelect, TextArea, Toggle, AttributesEditor, ATTRIBUTE_HINTS, stockBadge } from '../components/ui';
import { useData } from '../lib/DataContext';
import { fedExec, uploadProductImage } from '../lib/federationClient';
import { downloadCsv } from '../lib/csv';
import { peso } from '../lib/format';
import type { Category, OrgFilter, OrgSlug, Product } from '../lib/types';

type Draft = {
  org_slug: string; sku: string; name: string; description: string; category_id: string; supplier_id: string; unit: string;
  price: string; cost: string; stock_qty: string; reorder_level: string; max_stock: string; product_type: 'PRODUCT' | 'SERVICE';
  track_inventory: boolean; is_active: boolean; show_in_store: boolean; featured: boolean; image_url: string; attributes: Record<string, unknown>;
};

const blank = (org: string): Draft => ({
  org_slug: org, sku: '', name: '', description: '', category_id: '', supplier_id: '', unit: 'pc', price: '', cost: '0', stock_qty: '0',
  reorder_level: '10', max_stock: '100', product_type: 'PRODUCT', track_inventory: true, is_active: true, show_in_store: true, featured: false,
  image_url: '', attributes: Object.fromEntries((ATTRIBUTE_HINTS[org] ?? []).map((k) => [k, ''])),
});

function ProductsTab({ orgFilter }: { orgFilter: OrgFilter }) {
  const { products, organizations, categories, suppliers, mutate, orgBySlug } = useData();
  const [cat, setCat] = useState('all');
  const [stock, setStock] = useState('all');
  const [active, setActive] = useState('all');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(blank('plumbing'));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadErr, setUploadErr] = useState('');
  const [toDelete, setToDelete] = useState<Product | null>(null);

  const rows = useMemo(() => products.filter((p) =>
    (orgFilter === 'all' || p.org_slug === orgFilter) &&
    (cat === 'all' || p.category_name === cat) &&
    (stock === 'all' || p.stock_status === stock) &&
    (active === 'all' || (active === 'active' ? p.is_active : !p.is_active))), [products, orgFilter, cat, stock, active]);
  const t = useTable(rows, { search: (p) => `${p.sku} ${p.name} ${p.category_name ?? ''} ${p.org_name}`, initialSort: { key: 'sku', dir: 'asc' } });
  const catNames = Array.from(new Set(products.filter((p) => orgFilter === 'all' || p.org_slug === orgFilter).map((p) => p.category_name).filter(Boolean))) as string[];

  const draftOrg = orgBySlug(draft.org_slug);
  const orgCats = categories.filter((c) => c.org_id === draftOrg?.id);
  const orgSups = suppliers.filter((s) => s.org_id === draftOrg?.id);

  const openNew = () => { setDraft(blank(orgFilter === 'all' ? 'plumbing' : orgFilter)); setErrors({}); setUploadErr(''); setEditing('new'); };
  const openEdit = (p: Product) => {
    setDraft({
      org_slug: p.org_slug, sku: p.sku, name: p.name, description: p.description, category_id: p.category_id ?? '', supplier_id: p.supplier_id ?? '',
      unit: p.unit, price: String(p.price), cost: String(p.cost), stock_qty: String(p.stock_qty), reorder_level: String(p.reorder_level),
      max_stock: String(p.max_stock), product_type: p.product_type, track_inventory: p.track_inventory, is_active: p.is_active,
      show_in_store: p.show_in_store, featured: p.featured, image_url: p.image_url ?? '', attributes: { ...p.attributes },
    });
    setErrors({});
    setUploadErr('');
    setEditing(p);
  };

  const handleImageFile = async (file?: File) => {
    if (!file) return;
    setUploadingImg(true);
    setUploadErr('');
    try {
      const publicUrl = await uploadProductImage(draft.org_slug as OrgSlug, file);
      setDraft((d) => ({ ...d, image_url: publicUrl }));
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingImg(false);
    }
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!draftOrg) e.org = 'Choose an organization';
    if (!draft.sku.trim()) e.sku = 'SKU is required';
    if (!draft.name.trim()) e.name = 'Name is required';
    const price = Number(draft.price), cost = Number(draft.cost), qty = Number(draft.stock_qty), reorder = Number(draft.reorder_level), max = Number(draft.max_stock);
    if (!(price >= 0) || draft.price === '') e.price = 'Enter a price of 0 or more';
    if (!(cost >= 0)) e.cost = 'Cost must be 0 or more';
    if (!Number.isInteger(qty) || qty < 0) e.stock_qty = 'Whole number, 0 or more';
    if (!Number.isInteger(reorder) || reorder < 0) e.reorder_level = 'Whole number, 0 or more';
    if (!Number.isInteger(max) || max < 0) e.max_stock = 'Whole number, 0 or more';
    setErrors(e);
    if (Object.keys(e).length || !draftOrg) return;
    const attributes = Object.fromEntries(Object.entries(draft.attributes).filter(([, v]) => v !== ''));
    const row = {
      sku: draft.sku.trim(), name: draft.name.trim(), description: draft.description, category_id: draft.category_id || null,
      supplier_id: draft.supplier_id || null, unit: draft.unit || 'pc', price, cost, reorder_level: reorder, max_stock: max,
      product_type: draft.product_type, track_inventory: draft.track_inventory, is_active: draft.is_active, show_in_store: draft.show_in_store,
      featured: draft.featured, image_url: draft.image_url || null, attributes,
    };
    const ok = editing === 'new'
      ? await mutate(`Product ${row.sku} created in ${draftOrg.name}`, () => fedExec(draftOrg.slug, 'product_insert', { ...row, org_id: draftOrg.id, stock_qty: qty }), ['products', 'summaries', 'movements'])
      : await mutate(`Product ${row.sku} saved`, () => fedExec((editing as Product).org_slug, 'product_update', { id: (editing as Product).id, ...row }), ['products', 'summaries']);
    if (ok) setEditing(null);
  };

  const remove = async () => {
    if (!toDelete) return;
    await mutate(`Product ${toDelete.sku} deleted`, () => fedExec(toDelete.org_slug, 'product_delete', { id: toDelete.id }), ['products', 'summaries', 'movements']);
    setToDelete(null);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search SKU, name, category…" />
        <FilterSelect label="Category" value={cat} onChange={setCat} options={[{ value: 'all', label: 'All categories' }, ...catNames.sort().map((c) => ({ value: c, label: c }))]} />
        <FilterSelect label="Stock" value={stock} onChange={setStock} options={['all', 'In Stock', 'Low Stock', 'Out of Stock', 'Not tracked'].map((v) => ({ value: v, label: v === 'all' ? 'All stock levels' : v }))} />
        <FilterSelect label="Status" value={active} onChange={setActive} options={[{ value: 'all', label: 'Active + inactive' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
        <div className="flex-1" />
        <Btn onClick={() => downloadCsv('products.csv', t.filtered.map((p) => ({ organization: p.org_name, sku: p.sku, name: p.name, category: p.category_name, unit: p.unit, price: p.price, cost: p.cost, stock: p.stock_qty, reserved: p.reserved_qty, reorder_level: p.reorder_level, status: p.stock_status, active: p.is_active, attributes: p.attributes })))}>⇩ CSV</Btn>
        <Btn variant="primary" onClick={openNew}>+ Add product</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max">
            <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
              <th className="py-3 px-4"><SortHeader label="SKU" k="sku" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4"><SortHeader label="Name" k="name" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4">Org</th>
              <th className="py-3 px-4"><SortHeader label="Category" k="category_name" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4 text-right"><SortHeader label="Price" k="price" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4 text-right"><SortHeader label="Stock" k="stock_qty" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4">Stock status</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4" />
            </tr></thead>
            <tbody>
              {t.pageRows.map((p) => (
                <tr key={p.id} className="border-b border-[#f0f1f3] hover:bg-[#fafbfc] text-sm">
                  <td className="py-3 px-4 font-mono text-xs font-bold">{p.sku}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.name} className="w-10 h-10 rounded-lg object-cover border border-[#e0e3e7] shrink-0 bg-white" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg border border-dashed border-[#d0d5dd] bg-[#f8f9fa] shrink-0 flex items-center justify-center text-[10px] text-[#98a2b3]">No img</div>
                      )}
                      <div>
                        <p className="font-medium text-[#141414]">{p.name}</p>
                        <p className="text-[11px] text-[#6b7178] truncate max-w-xs">{Object.entries(p.attributes ?? {}).filter(([, v]) => typeof v !== 'object').slice(0, 3).map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4"><OrgBadge slug={p.org_slug} name={p.org_name} /></td>
                  <td className="py-3 px-4 text-[#6b7178]">{p.category_name ?? '—'}</td>
                  <td className="py-3 px-4 text-right font-mono">{peso(p.price)}</td>
                  <td className="py-3 px-4 text-right font-mono">{p.stock_qty}{p.reserved_qty > 0 && <span className="text-[10px] text-[#6b7178]"> ({p.reserved_qty} held)</span>}</td>
                  <td className="py-3 px-4">{stockBadge(p.stock_status)}</td>
                  <td className="py-3 px-4"><StatusBadge variant={p.is_active ? 'green' : 'gray'} label={p.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="py-3 px-4 text-right whitespace-nowrap"><Btn size="sm" onClick={() => openEdit(p)}>Edit</Btn> <Btn size="sm" variant="ghost" onClick={() => setToDelete(p)}>Delete</Btn></td>
                </tr>
              ))}
              {t.pageRows.length === 0 && <tr><td colSpan={9} className="py-12 text-center text-sm text-[#6b7178]">No products match.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
      </Card>

      <Modal open={editing !== null} title={editing === 'new' ? 'Add product' : `Edit ${draft.sku}`} onClose={() => setEditing(null)} wide>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Select label="Organization" value={draft.org_slug} disabled={editing !== 'new'}
            onChange={(v) => setDraft({ ...blank(v), sku: draft.sku, name: draft.name, price: draft.price })}
            options={organizations.map((o) => ({ value: o.slug, label: o.name }))} />
          <Select label="Type" value={draft.product_type} onChange={(v) => setDraft({ ...draft, product_type: v as Draft['product_type'] })} options={[{ value: 'PRODUCT', label: 'Product' }, { value: 'SERVICE', label: 'Service' }]} />
          <Input label="SKU" required value={draft.sku} onChange={(v) => setDraft({ ...draft, sku: v })} error={errors.sku} />
          <Input label="Name" required value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} error={errors.name} />
          <Select label="Category" value={draft.category_id} onChange={(v) => setDraft({ ...draft, category_id: v })} options={[{ value: '', label: '— None —' }, ...orgCats.map((c) => ({ value: c.id, label: c.name }))]} />
          <Select label="Supplier" value={draft.supplier_id} onChange={(v) => setDraft({ ...draft, supplier_id: v })} options={[{ value: '', label: '— None —' }, ...orgSups.map((s) => ({ value: s.id, label: s.name }))]} />
          <Input label="Price (PHP)" type="number" min="0" step="0.01" required value={draft.price} onChange={(v) => setDraft({ ...draft, price: v })} error={errors.price} />
          <Input label="Cost (PHP)" type="number" min="0" step="0.01" value={draft.cost} onChange={(v) => setDraft({ ...draft, cost: v })} error={errors.cost} />
          <Input label="Unit" value={draft.unit} onChange={(v) => setDraft({ ...draft, unit: v })} />
          {editing === 'new'
            ? <Input label="Opening stock" type="number" min="0" value={draft.stock_qty} onChange={(v) => setDraft({ ...draft, stock_qty: v })} error={errors.stock_qty} />
            : <Input label="Stock (change it from Inventory)" value={draft.stock_qty} onChange={() => undefined} readOnly />}
          <Input label="Reorder level" type="number" min="0" value={draft.reorder_level} onChange={(v) => setDraft({ ...draft, reorder_level: v })} error={errors.reorder_level} />
          <Input label="Max stock" type="number" min="0" value={draft.max_stock} onChange={(v) => setDraft({ ...draft, max_stock: v })} error={errors.max_stock} />
          <div className="md:col-span-2 rounded-xl border border-[#e0e3e7] bg-[#fafbfc] p-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-24 h-24 rounded-xl border border-[#e0e3e7] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                {draft.image_url ? (
                  <img src={draft.image_url} alt={draft.name || 'Product preview'} className="w-full h-full object-contain p-1" />
                ) : (
                  <span className="text-[11px] text-[#98a2b3] text-center px-2">No image</span>
                )}
              </div>
              <div className="flex-1 w-full space-y-2">
                <Input label="Image URL" value={draft.image_url} onChange={(v) => setDraft({ ...draft, image_url: v })} placeholder="https://… or upload below" />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-xs font-semibold text-[#141414] cursor-pointer hover:bg-[#f4f5f7]">
                    <span>{uploadingImg ? 'Uploading…' : 'Upload image file'}</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploadingImg} onChange={(e) => { void handleImageFile(e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  {draft.image_url && (
                    <button type="button" onClick={() => setDraft({ ...draft, image_url: '' })} className="text-xs text-[#dc2626] hover:underline">Remove image</button>
                  )}
                  {uploadErr && <span className="text-xs text-[#dc2626]">{uploadErr}</span>}
                </div>
              </div>
            </div>
          </div>
          <div className="md:col-span-2"><TextArea label="Description" value={draft.description} onChange={(v) => setDraft({ ...draft, description: v })} /></div>
          <div className="md:col-span-2"><AttributesEditor value={draft.attributes} onChange={(a) => setDraft({ ...draft, attributes: a })} /></div>
          <div className="md:col-span-2 flex flex-wrap gap-4">
            <Toggle label="Active" checked={draft.is_active} onChange={(v) => setDraft({ ...draft, is_active: v })} />
            <Toggle label="Shown in store" checked={draft.show_in_store} onChange={(v) => setDraft({ ...draft, show_in_store: v })} />
            <Toggle label="Featured" checked={draft.featured} onChange={(v) => setDraft({ ...draft, featured: v })} />
            <Toggle label="Track inventory" checked={draft.track_inventory} onChange={(v) => setDraft({ ...draft, track_inventory: v })} />
          </div>
        </div>
        {errors.org && <p className="text-xs text-[#dc2626] mt-2">{errors.org}</p>}
        <div className="flex justify-end gap-2 pt-4"><Btn onClick={() => setEditing(null)}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></div>
      </Modal>
      <ConfirmDialog open={!!toDelete} title={`Delete ${toDelete?.sku}?`} confirmLabel="Delete"
        message="Products that appear on orders cannot be deleted (deactivate them instead). This cannot be undone."
        onCancel={() => setToDelete(null)} onConfirm={remove} />
    </>
  );
}

function CategoriesTab({ orgFilter }: { orgFilter: OrgFilter }) {
  const { categories, organizations, products, mutate, orgBySlug } = useData();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [draft, setDraft] = useState({ org_slug: 'plumbing', name: '', slug: '', code_prefix: '', description: '', sort_order: '0', is_active: true });
  const [err, setErr] = useState('');
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const rows = categories.filter((c) => orgFilter === 'all' || orgBySlug(orgFilter)?.id === c.org_id);
  const count = (id: string) => products.filter((p) => p.category_id === id).length;

  const save = async () => {
    const org = orgBySlug(draft.org_slug);
    if (!draft.name.trim() || !org) return setErr('Name and organization are required');
    const row = { name: draft.name.trim(), slug: draft.slug || draft.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'), code_prefix: draft.code_prefix, description: draft.description, sort_order: Number(draft.sort_order) || 0, is_active: draft.is_active };
    const ok = editing === 'new'
      ? await mutate(`Category ${row.name} created`, () => fedExec(org.slug, 'category_insert', { ...row, org_id: org.id }), ['categories'])
      : await mutate(`Category ${row.name} saved`, () => fedExec(org.slug, 'category_update', { id: (editing as Category).id, ...row }), ['categories', 'products']);
    if (ok) setEditing(null);
  };

  return (
    <>
      <div className="flex justify-end mb-4">
        <Btn variant="primary" onClick={() => { setErr(''); setDraft({ org_slug: orgFilter === 'all' ? 'plumbing' : orgFilter, name: '', slug: '', code_prefix: '', description: '', sort_order: '0', is_active: true }); setEditing('new'); }}>+ Add category</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
          <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono"><th className="py-3 px-4">Name</th><th className="py-3 px-4">Org</th><th className="py-3 px-4">Prefix</th><th className="py-3 px-4 text-right">Products</th><th className="py-3 px-4">Status</th><th /></tr></thead>
          <tbody>
            {rows.map((c) => {
              const org = organizations.find((o) => o.id === c.org_id);
              return (
                <tr key={c.id} className="border-b border-[#f0f1f3]">
                  <td className="py-3 px-4 font-medium">{c.name}<span className="text-[11px] text-[#6b7178] font-mono"> /{c.slug}</span></td>
                  <td className="py-3 px-4">{org && <OrgBadge slug={org.slug} name={org.name} />}</td>
                  <td className="py-3 px-4 font-mono text-xs">{c.code_prefix || '—'}</td>
                  <td className="py-3 px-4 text-right font-mono">{count(c.id)}</td>
                  <td className="py-3 px-4"><StatusBadge variant={c.is_active ? 'green' : 'gray'} label={c.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <Btn size="sm" onClick={() => { setErr(''); setDraft({ org_slug: org?.slug ?? 'plumbing', name: c.name, slug: c.slug, code_prefix: c.code_prefix, description: c.description, sort_order: String(c.sort_order), is_active: c.is_active }); setEditing(c); }}>Edit</Btn>{' '}
                    <Btn size="sm" variant="ghost" onClick={() => setToDelete(c)}>Delete</Btn>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={6} className="py-12 text-center text-[#6b7178]">No categories.</td></tr>}
          </tbody>
        </table></div>
      </Card>
      <Modal open={editing !== null} title={editing === 'new' ? 'Add category' : 'Edit category'} onClose={() => setEditing(null)}>
        <div className="space-y-3">
          <Select label="Organization" value={draft.org_slug} disabled={editing !== 'new'} onChange={(v) => setDraft({ ...draft, org_slug: v })} options={organizations.map((o) => ({ value: o.slug, label: o.name }))} />
          <Input label="Name" required value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
          <div className="grid grid-cols-3 gap-3">
            <Input label="URL slug" value={draft.slug} onChange={(v) => setDraft({ ...draft, slug: v })} placeholder="auto" />
            <Input label="SKU prefix" value={draft.code_prefix} onChange={(v) => setDraft({ ...draft, code_prefix: v })} />
            <Input label="Sort order" type="number" value={draft.sort_order} onChange={(v) => setDraft({ ...draft, sort_order: v })} />
          </div>
          <TextArea label="Description" value={draft.description} onChange={(v) => setDraft({ ...draft, description: v })} />
          <Toggle label="Active" checked={draft.is_active} onChange={(v) => setDraft({ ...draft, is_active: v })} />
          {err && <p className="text-xs text-[#dc2626]">{err}</p>}
          <div className="flex justify-end gap-2"><Btn onClick={() => setEditing(null)}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></div>
        </div>
      </Modal>
      <ConfirmDialog open={!!toDelete} title={`Delete ${toDelete?.name}?`} confirmLabel="Delete" message="Categories that still have products cannot be deleted."
        onCancel={() => setToDelete(null)} onConfirm={async () => { if (toDelete) { const org = organizations.find((o) => o.id === toDelete.org_id); if (org) await mutate('Category deleted', () => fedExec(org.slug, 'category_delete', { id: toDelete.id }), ['categories']); } setToDelete(null); }} />
    </>
  );
}

export default function Products({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const [tab, setTab] = useState<'products' | 'categories'>('products');
  return (
    <DataState keys={['products', 'categories', 'suppliers', 'organizations']}>
      {!embedded && <PageHeader title="Products & Categories" subtitle="Full catalogue of every organization. Org-specific fields are kept in attributes." />}
      <div className="flex gap-1 mb-4" role="tablist">
        {(['products', 'categories'] as const).map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${tab === x ? 'bg-[#141414] text-white' : 'bg-white border border-[#e0e3e7] text-[#6b7178]'}`}>{x === 'products' ? 'Products' : 'Categories'}</button>
        ))}
      </div>
      {tab === 'products' ? <ProductsTab orgFilter={orgFilter} /> : <CategoriesTab orgFilter={orgFilter} />}
    </DataState>
  );
}
