import { useState } from 'react'
import { Boxes, Plus, Save } from 'lucide-react'
import { FilterBar, Pagination } from '@ui/DataTable.jsx'
import { Badge, Button, EmptyState, ErrorState, PageHeader, Thumb } from '@ui/ui.jsx'
import { date, errorMessage, fieldErrors, money } from '@ui/lib.js'
import { useList, useUnsavedWarning } from '@ui/hooks.js'
import { useFeedback, useSession } from '@ui/context.js'
import api from '../api.js'

function StockInput({ stock, value, error, onChange }) {
  const changed = value !== undefined
  const free = Number(changed ? value : stock.quantity) - stock.reserved_quantity
  return (
    <li className="grid gap-1.5 rounded-lg border border-line px-3 py-2.5">
      <label htmlFor={`stock-${stock.id}`} className="flex items-center justify-between gap-2 text-[13px]"><b>{stock.size} / {stock.colour}</b>{free <= 0 ? <Badge tone="bad">Out</Badge> : free <= 5 ? <Badge tone="warn">Low</Badge> : null}</label>
      <input id={`stock-${stock.id}`} type="number" min={stock.reserved_quantity} inputMode="numeric" className={`control control-sm tabular ${changed ? 'control-on' : ''}`} aria-invalid={error ? true : undefined} value={changed ? value : stock.quantity} onChange={(event) => onChange(event.target.value)} onFocus={(event) => event.target.select()} />
      <span className={`text-[12px] ${error ? 'font-medium text-danger' : 'text-muted'}`}>{error || (stock.reserved_quantity > 0 ? `${stock.reserved_quantity} reserved for orders` : 'None reserved')}</span>
    </li>
  )
}

export default function Stock() {
  const list = useList(api, '/vendor/products')
  const { toast } = useFeedback()
  const { refreshCounters } = useSession()
  const [edits, setEdits] = useState({})
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const count = Object.keys(edits).length
  useUnsavedWarning(count > 0)

  function edit(stock, value) {
    setErrors((current) => ({ ...current, [stock.id]: undefined }))
    setEdits((current) => {
      const next = { ...current, [stock.id]: value }
      if (value !== '' && Number(value) === stock.quantity) delete next[stock.id]
      return next
    })
  }
  async function save() {
    const bad = Object.fromEntries(Object.entries(edits).filter(([, value]) => !/^\d+$/.test(value)).map(([id]) => [id, 'Enter a whole number']))
    if (Object.keys(bad).length) { setErrors(bad); return toast('Enter whole numbers, 0 or more.', 'error') }
    setSaving(true)
    try {
      await api.put('/vendor/stock', { items: Object.entries(edits).map(([id, quantity]) => ({ id: Number(id), quantity: Number(quantity) })) })
      toast('Stock saved')
      setEdits({})
      setErrors({})
      list.reload()
      refreshCounters()
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(fieldErrors(error)).filter(([key]) => key.startsWith('stock.')).map(([key, message]) => [key.slice(6), message])))
      toast(errorMessage(error), 'error')
    } finally { setSaving(false) }
  }

  return (
    <>
      <PageHeader title="Products and stock" subtitle="Type new quantities, then save them together">
        <Button icon={Plus} to="/submissions/new">Add product</Button>
      </PageHeader>
      <div className="panel">
        <FilterBar list={list} placeholder="Product or SKU" filters={[{ key: 'stock', label: 'Stock', items: [{ value: 'low', label: 'Low (5 or fewer)' }, { value: 'out', label: 'Out of stock' }] }, { key: 'active', label: 'Orders', items: [{ value: '1', label: 'Receiving orders' }, { value: '0', label: 'Paused' }] }]} />
        {list.error && !list.loaded && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loaded && !list.error && <div className="grid gap-3 p-4">{[0, 1, 2, 3].map((key) => <div key={key} className="skeleton h-28" />)}</div>}
        {list.loaded && list.rows.length === 0 && <EmptyState icon={Boxes} title="No products here" body="Clear the search and filters, or add a product for AutoWave to review."><Button icon={Plus} to="/submissions/new">Add product</Button></EmptyState>}
        <ul className={`divide-y divide-line transition-opacity ${list.loading && list.loaded ? 'opacity-60' : ''}`}>
          {list.rows.map((row) => (
            <li key={row.id} className="grid gap-3 p-4 lg:grid-cols-[280px_1fr]">
              <div className="flex items-start gap-3">
                <Thumb src={row.image_url} size={56} />
                <div className="min-w-0">
                  <b className="block">{row.name}</b>
                  <span className="block text-[12.5px] text-muted">Your SKU {row.supplier_sku}</span>
                  <span className="block text-[12.5px] text-muted">{money(row.supplier_cost)} per piece · checked {date(row.stock_verified_at)}</span>
                  {!row.is_active && <Badge>{row.offer_status === 'accepted' ? 'Waiting for AutoWave to select you' : 'Paused by AutoWave'}</Badge>}
                  {row.product_status && row.product_status !== 'published' && <Badge tone="warn">{row.product_status === 'pending' ? 'Waiting for approval' : row.product_status === 'rejected' ? 'Needs changes' : row.product_status}</Badge>}
                </div>
              </div>
              <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
                {row.stocks.map((stock) => <StockInput key={stock.id} stock={stock} value={edits[stock.id]} error={errors[stock.id]} onChange={(value) => edit(stock, value)} />)}
              </ul>
            </li>
          ))}
        </ul>
        <Pagination meta={list.meta} onChange={list.set} />
      </div>
      {count > 0 && (
        <div className="page-enter sticky bottom-4 z-20 mx-auto mt-4 flex w-full max-w-lg items-center gap-3 rounded-lg bg-night px-4 py-3 text-white shadow-float">
          <span className="flex-1 font-semibold">{count} unsaved {count === 1 ? 'change' : 'changes'}</span>
          <button type="button" className="px-2 text-[13.5px] font-semibold text-white/80 hover:text-white" disabled={saving} onClick={() => { setEdits({}); setErrors({}) }}>Discard</button>
          <Button size="sm" icon={Save} loading={saving} onClick={save}>Save stock</Button>
        </div>
      )}
    </>
  )
}
