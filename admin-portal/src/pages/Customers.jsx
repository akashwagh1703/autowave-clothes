import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, UserCheck, Users } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Button, Details, Loaded, PageHeader, SidePanel, Status } from '@ui/ui.jsx'
import { date, dateTime, money, number, options } from '@ui/lib.js'
import { useAction, useFetch, useList } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

function CustomerPanel({ id, onClose, onChanged }) {
  const state = useFetch(api, id ? `/admin/customers/${id}` : null)
  const { busy, run } = useAction()
  const { confirm } = useFeedback()
  const record = state.data?.id === id ? state.data : null
  const blocked = record?.status === 'blocked'

  async function toggle() {
    if (!blocked && !(await confirm({ title: `Block ${record.name}?`, body: 'They are signed out and cannot sign in or place orders until you unblock them.', action: 'Block customer', danger: true }))) return
    const response = await run('status', () => api.put(`/admin/customers/${id}`, { status: blocked ? 'active' : 'blocked' }))
    if (response) { state.setData({ ...record, status: response.data.data.status }); onChanged() }
  }

  return (
    <SidePanel open={Boolean(id)} onClose={onClose} title={record?.name || 'Customer'} subtitle={record && <Status value={record.status} />} footer={record && <Button variant={blocked ? 'primary' : 'danger-soft'} icon={blocked ? UserCheck : Ban} loading={busy === 'status'} onClick={toggle}>{blocked ? 'Unblock customer' : 'Block customer'}</Button>}>
      <Loaded state={{ ...state, data: record }}>{(data) => (
        <div className="grid gap-5">
          <Details items={[['Mobile', data.mobile], ['Email', data.email], ['Paid orders', number(data.orders_count)], ['Total spent', money(data.spent)], ['Joined', date(data.created_at)], ['Last sign-in', dateTime(data.last_login_at)]]} />
          <section>
            <h3 className="mb-2 text-[14.5px]">Latest orders</h3>
            {data.orders.length === 0 ? <p className="text-muted">No orders yet</p> : (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {data.orders.map((order) => (
                  <li key={order.id}><Link to={`/orders/${order.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-well"><span className="min-w-0 flex-1"><b className="block text-teal-dark">{order.order_number}</b><span className="text-[12.5px] text-muted">{date(order.created_at)}</span></span><Status value={order.status} /><b className="tabular">{money(order.grand_total)}</b></Link></li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-[14.5px]">Saved addresses</h3>
            {data.addresses.length === 0 ? <p className="text-muted">No saved addresses</p> : (
              <ul className="grid gap-2">
                {data.addresses.map((address) => <li key={address.id} className="rounded-lg border border-line px-3 py-2.5"><b>{address.label || 'Address'}</b><p className="text-muted">{[address.recipient_name, address.line1, address.line2, address.city, address.state, address.pincode].filter(Boolean).join(', ')}</p></li>)}
              </ul>
            )}
          </section>
        </div>
      )}</Loaded>
    </SidePanel>
  )
}

export default function Customers() {
  const list = useList(api, '/admin/customers')
  const [selected, setSelected] = useState(null)
  return (
    <>
      <PageHeader title="Customers" subtitle="People who signed in on the store" />
      <div className="panel">
        <FilterBar list={list} placeholder="Name, mobile or email" filters={[
          { key: 'activity', label: 'Orders', any: 'All customers', items: [{ value: 'buyers', label: 'Has ordered' }, { value: 'none', label: 'Never ordered' }] },
          { key: 'status', label: 'Status', items: options(['active', 'blocked']) },
          { type: 'dates' },
        ]} />
        <DataTable
          list={list}
          onRowClick={(row) => setSelected(row.id)}
          empty={{ icon: Users, title: 'No customers yet', body: 'Customers appear here after their first sign-in.' }}
          columns={[
            { key: 'name', label: 'Customer', sort: 'name', render: (row) => <><b className="text-teal-dark">{row.name}</b>{row.email && <span className="block text-[12.5px] text-muted">{row.email}</span>}</> },
            { key: 'mobile', label: 'Mobile', render: (row) => <span className="tabular">{row.mobile || '—'}</span> },
            { key: 'orders_count', label: 'Orders', sort: 'orders_count', align: 'right' },
            { key: 'spent', label: 'Spent', align: 'right', render: (row) => money(row.spent) },
            { key: 'created_at', label: 'Joined', sort: 'created_at', render: (row) => date(row.created_at) },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> },
          ]}
        />
      </div>
      <CustomerPanel id={selected} onClose={() => setSelected(null)} onChanged={list.reload} />
    </>
  )
}
