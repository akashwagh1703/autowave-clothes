import { useNavigate } from 'react-router-dom'
import { Check, ShoppingBag } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Badge, Button, PageHeader, Status, Tabs } from '@ui/ui.jsx'
import { dateTime, money, vendorOrderLabel } from '@ui/lib.js'
import { useAction, useList } from '@ui/hooks.js'
import { useSession } from '@ui/context.js'
import api from '../api.js'

export default function Orders() {
  const navigate = useNavigate()
  const list = useList(api, '/vendor/orders')
  const { busy, run } = useAction()
  const { refreshCounters } = useSession()
  const counts = list.meta.counts || {}

  async function accept(row) {
    if (await run(`accept-${row.id}`, () => api.post(`/vendor/orders/${row.id}/accept`))) { list.reload(); refreshCounters() }
  }

  return (
    <>
      <PageHeader title="Orders" subtitle="Approve or reject, then pack and dispatch once AutoWave confirms" />
      <div className="panel">
        <Tabs label="Order stage" value={list.query.group || ''} onChange={(group) => list.set({ group })} items={[
          { value: '', label: 'All', count: counts.all },
          { value: 'new', label: 'New', count: counts.new },
          { value: 'waiting', label: 'Waiting for AutoWave', count: counts.waiting },
          { value: 'progress', label: 'In progress', count: counts.progress },
          { value: 'dispatched', label: 'Dispatched', count: counts.dispatched },
          { value: 'delivered', label: 'Delivered', count: counts.delivered },
          { value: 'closed', label: 'Rejected or cancelled', count: counts.closed },
        ]} />
        <FilterBar list={list} placeholder="Order, product or tracking number" filters={[{ key: 'due', label: 'Dispatch', any: 'Any due date', items: [{ value: 'overdue', label: 'Overdue' }] }, { type: 'dates' }]} />
        <DataTable
          list={list}
          onRowClick={(row) => navigate(`/orders/${row.id}`)}
          empty={{ icon: ShoppingBag, title: 'No orders yet', body: 'Orders AutoWave sends you appear here.' }}
          columns={[
            { key: 'supplier_order_number', label: 'Order', render: (row) => <><b className="text-teal-dark">{row.supplier_order_number}</b><span className="block text-[12.5px] text-muted">{dateTime(row.created_at)}</span></> },
            { key: 'items', label: 'Items', render: (row) => <div className="max-w-xs">{row.items.slice(0, 2).map((item) => <span key={item.id} className="block truncate">{item.name} <span className="text-muted">({item.variant})</span> × {item.quantity}</span>)}{row.items.length > 2 && <span className="text-[12.5px] text-muted">and {row.items.length - 2} more</span>}</div> },
            { key: 'delivery', label: 'Ship to', wide: true, render: (row) => (row.delivery ? `${row.delivery.city || ''} ${row.delivery.pincode || ''}` : '—') },
            { key: 'dispatch_due_at', label: 'Dispatch by', sort: 'dispatch_due_at', render: (row) => <>{row.dispatch_due_at ? dateTime(row.dispatch_due_at) : 'After approval'}{row.overdue && <span className="block"><Badge tone="bad">Overdue</Badge></span>}</> },
            { key: 'settlement_amount', label: 'You earn', sort: 'supplier_cost_total', align: 'right', render: (row) => <b>{money(row.settlement_amount)}</b> },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} label={vendorOrderLabel(row.status, 'vendor')} /> },
          ]}
          actions={(row) => row.status === 'assigned' && <Button size="sm" icon={Check} loading={busy === `accept-${row.id}`} onClick={() => accept(row)}>Approve</Button>}
        />
      </div>
    </>
  )
}
