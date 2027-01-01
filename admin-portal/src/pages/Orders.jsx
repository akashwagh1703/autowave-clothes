import { useNavigate } from 'react-router-dom'
import { Download, ShoppingBag } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Button, PageHeader, Status, Tabs } from '@ui/ui.jsx'
import { dateTime, day, download, money, options } from '@ui/lib.js'
import { useAction, useFetch, useList } from '@ui/hooks.js'
import api from '../api.js'

const NEEDS_YOU = ['pending_review', 'action_required', 'approval_pending', 'dispatch_pending']
const TABS = [
  { value: 'all', label: 'All' },
  { value: 'you', label: 'Needs you', stage: NEEDS_YOU.join(',') },
  { value: 'vendor', label: 'With vendor', stage: 'vendor_pending' },
  { value: 'fulfilment', label: 'In fulfilment', stage: 'in_fulfilment' },
  { value: 'delivered', label: 'Delivered', status: 'delivered' },
  { value: 'unpaid', label: 'Awaiting payment', status: 'pending_payment' },
  { value: 'cancelled', label: 'Cancelled', status: 'cancelled' },
]
export default function Orders() {
  const navigate = useNavigate()
  const list = useList(api, '/admin/orders')
  const lookups = useFetch(api, '/admin/lookups')
  const { busy, run } = useAction()
  const counts = list.meta.counts || {}
  const stages = list.meta.stages || {}
  const add = (values, source) => values.reduce((sum, value) => sum + Number(source[value] || 0), 0)
  const total = ({ stage, status }) => (stage ? add(stage.split(','), stages) : add(status ? [status] : Object.keys(counts), counts))
  const { stage = '', status = '' } = list.query
  const current = TABS.find((tab) => (tab.stage || '') === stage && (tab.status || '') === status) || (NEEDS_YOU.includes(stage) && !status ? TABS[1] : null)

  function exportCsv() {
    const { page: _page, per_page: _size, sort: _sort, dir: _dir, ...filters } = list.query
    run('export', () => download(api, '/admin/orders/export', filters, `orders-${day()}.csv`), 'Orders downloaded')
  }

  return (
    <>
      <PageHeader title="Orders" subtitle="Review, send to a vendor, approve and follow each order to delivery">
        <Button variant="secondary" icon={Download} loading={busy === 'export'} onClick={exportCsv}>Export CSV</Button>
      </PageHeader>
      <div className="panel">
        <Tabs label="Order status" value={current?.value} onChange={(value) => { const tab = TABS.find((item) => item.value === value); list.set({ stage: tab.stage || '', status: tab.status || '' }) }} items={TABS.map((tab) => ({ value: tab.value, label: tab.label, count: total(tab) }))} />
        <FilterBar
          list={list}
          placeholder="Order number, name or mobile"
          filters={[
            { key: 'stage', label: 'Stage', items: [{ value: NEEDS_YOU.join(','), label: 'Needs you' }, ...options([...NEEDS_YOU, 'vendor_pending', 'in_fulfilment', 'completed'])] },
            { key: 'payment_status', label: 'Payment', items: options(['paid', 'pending']) },
            { key: 'vendor_id', label: 'Vendor', items: (lookups.data?.vendors || []).map((vendor) => ({ value: vendor.id, label: vendor.business_name })) },
            { type: 'dates' },
          ]}
        />
        <DataTable
          list={list}
          onRowClick={(row) => navigate(`/orders/${row.id}`)}
          empty={{ icon: ShoppingBag, title: 'No orders yet', body: 'New orders appear here as soon as customers check out.' }}
          columns={[
            { key: 'order_number', label: 'Order', sort: 'order_number', render: (row) => <><b className="text-teal-dark">{row.order_number}</b><span className="block text-[12.5px] text-muted">{row.pieces} {row.pieces === 1 ? 'piece' : 'pieces'}</span></> },
            { key: 'customer', label: 'Customer', render: (row) => <>{row.customer}<span className="tabular block text-[12.5px] text-muted">{row.mobile}</span></> },
            { key: 'created_at', label: 'Placed on', sort: 'created_at', render: (row) => dateTime(row.created_at) },
            { key: 'review_status', label: 'Stage', render: (row) => <>{row.review_status ? <Status value={row.review_status} /> : '—'}{row.vendors.length > 0 && <span className="mt-0.5 block text-[12.5px] text-muted">{row.vendors.join(', ')}</span>}</> },
            { key: 'status', label: 'Customer sees', render: (row) => <Status value={row.status} /> },
            { key: 'payment_status', label: 'Payment', render: (row) => <Status value={row.payment_status} /> },
            { key: 'grand_total', label: 'Total', sort: 'grand_total', align: 'right', render: (row) => <b>{money(row.grand_total)}</b> },
          ]}
        />
      </div>
    </>
  )
}
