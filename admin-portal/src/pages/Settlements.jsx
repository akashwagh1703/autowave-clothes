import { useState } from 'react'
import { CircleCheck, Plus, Wallet, XCircle } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Button, Details, ErrorState, Loaded, PageHeader, SidePanel, Status } from '@ui/ui.jsx'
import { Input, Select } from '@ui/form.jsx'
import { date, dateTime, day, money, number, options } from '@ui/lib.js'
import { useAction, useFetch, useForm, useList } from '@ui/hooks.js'
import { useFeedback, useSession } from '@ui/context.js'
import api from '../api.js'

function OrderLines({ rows }) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {rows.map((row) => <li key={row.id} className="flex justify-between gap-3 px-3 py-2.5"><span><b className="block">{row.supplier_order_number}</b><span className="text-[12.5px] text-muted">Delivered {date(row.delivered_at)}</span></span><b className="tabular">{money(row.amount ?? row.supplier_cost_total)}</b></li>)}
    </ul>
  )
}

function CreatePanel({ vendors, onClose, onSaved }) {
  const form = useForm({ vendor_id: '', period_start: `${day().slice(0, 8)}01`, period_end: day(), adjustment_amount: '' })
  const { values } = form
  const { toast } = useFeedback()
  const ready = values.vendor_id && values.period_start && values.period_end && values.period_start <= values.period_end
  const preview = useFetch(api, ready ? '/admin/settlements/preview' : null, { vendor_id: values.vendor_id, period_start: values.period_start, period_end: values.period_end })
  const data = ready && !preview.loading ? preview.data : null
  const net = Number(data?.gross_amount || 0) + Number(values.adjustment_amount || 0)

  const save = form.submit(async (body) => {
    const response = await api.post('/admin/settlements', { ...body, adjustment_amount: body.adjustment_amount || 0 })
    toast(response.data.message)
    onSaved()
  }, () => ({ vendor_id: values.vendor_id ? '' : 'Choose a vendor.', adjustment_amount: net < 0 ? 'The deduction is larger than the settlement.' : '' }))

  return (
    <SidePanel open onClose={onClose} title="Create settlement" subtitle="Pay a vendor for the orders they delivered" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={form.saving} disabled={!data?.count}>Create settlement</Button></>}>
      <div className="grid gap-4">
        <Select label="Vendor" required placeholder="Choose a vendor" items={vendors.map((row) => ({ value: row.id, label: row.business_name }))} {...form.bind('vendor_id')} />
        <div className="grid grid-cols-2 items-start gap-4">
          <Input label="Delivered from" required type="date" max={values.period_end} {...form.bind('period_start')} />
          <Input label="Delivered to" required type="date" min={values.period_start} max={day()} {...form.bind('period_end')} />
        </div>
        {ready && preview.error && <ErrorState message={preview.error} onRetry={preview.reload} />}
        {ready && preview.loading && <div className="skeleton h-28" />}
        {data && data.count === 0 && <p className="rounded-lg bg-well px-4 py-5 text-center text-muted">No unsettled deliveries in these dates.</p>}
        {data?.count > 0 && <>
          <Input label="Adjustment" prefix="₹" type="number" step="0.01" placeholder="0" hint="Use a minus sign to deduct, for example -150" {...form.bind('adjustment_amount')} />
          <dl className="grid gap-2 rounded-lg bg-teal-soft px-4 py-3">
            <div className="flex justify-between"><dt>{number(data.count)} delivered order(s)</dt><dd className="tabular">{money(data.gross_amount)}</dd></div>
            <div className="flex justify-between"><dt>Adjustment</dt><dd className="tabular">{money(values.adjustment_amount)}</dd></div>
            <div className="flex justify-between border-t border-line-strong pt-2 text-[16px] font-bold"><dt>To pay</dt><dd className="tabular">{money(net)}</dd></div>
          </dl>
          <OrderLines rows={data.orders} />
          {data.count > data.orders.length && <p className="text-[13px] text-muted">and {number(data.count - data.orders.length)} more</p>}
        </>}
      </div>
    </SidePanel>
  )
}

function DetailPanel({ id, onClose, onChanged }) {
  const state = useFetch(api, `/admin/settlements/${id}`)
  const { busy, run } = useAction()
  const { confirm } = useFeedback()
  const record = state.data

  async function move(status) {
    const question = status === 'paid'
      ? { title: `Mark ${money(record.net_amount)} as paid?`, body: `Do this after you have sent the money to ${record.vendor}. It cannot be undone.`, action: 'Mark as paid' }
      : { title: 'Cancel this settlement?', body: 'Its orders become available for a new settlement.', action: 'Cancel settlement', danger: true }
    if (!(await confirm(question))) return
    if (await run(status, () => api.put(`/admin/settlements/${id}`, { status }))) { state.reload(); onChanged() }
  }

  return (
    <SidePanel open onClose={onClose} title={record?.settlement_number || 'Settlement'} subtitle={record && <Status value={record.status} />} footer={record?.status === 'pending' && <><Button variant="danger-soft" icon={XCircle} loading={busy === 'cancelled'} disabled={Boolean(busy)} onClick={() => move('cancelled')}>Cancel settlement</Button><Button icon={CircleCheck} loading={busy === 'paid'} disabled={Boolean(busy)} onClick={() => move('paid')}>Mark as paid</Button></>}>
      <Loaded state={state}>{(data) => (
        <div className="grid gap-5">
          <Details items={[['Vendor', data.vendor], ['Period', `${date(data.period_start)} – ${date(data.period_end)}`], ['Orders', money(data.gross_amount)], ['Adjustment', money(data.adjustment_amount)], ['To pay', <b key="net" className="text-[17px]">{money(data.net_amount)}</b>], ['Paid on', data.paid_at && dateTime(data.paid_at)]]} />
          {data.items.length > 0 ? <OrderLines rows={data.items} /> : <p className="text-muted">The orders were released when this settlement was cancelled.</p>}
        </div>
      )}</Loaded>
    </SidePanel>
  )
}

export default function Settlements() {
  const list = useList(api, '/admin/settlements')
  const lookups = useFetch(api, '/admin/lookups')
  const { refreshCounters } = useSession()
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState(null)
  const vendors = lookups.data?.vendors || []
  const changed = () => { list.reload(); refreshCounters() }

  return (
    <>
      <PageHeader title="Settlements" subtitle="Payments to vendors for delivered orders"><Button icon={Plus} onClick={() => setCreating(true)}>Create settlement</Button></PageHeader>
      <div className="panel">
        <FilterBar list={list} placeholder="Settlement number or vendor" filters={[{ key: 'status', label: 'Status', items: options(['pending', 'paid', 'cancelled']) }, { key: 'vendor_id', label: 'Vendor', items: vendors.map((row) => ({ value: row.id, label: row.business_name })) }, { type: 'dates' }]} />
        <DataTable
          list={list}
          onRowClick={(row) => setSelected(row.id)}
          empty={{ icon: Wallet, title: 'No settlements yet', body: 'Create one when a vendor has delivered orders to be paid for.', children: <Button icon={Plus} onClick={() => setCreating(true)}>Create settlement</Button> }}
          columns={[
            { key: 'settlement_number', label: 'Settlement', render: (row) => <><b className="text-teal-dark">{row.settlement_number}</b><span className="block text-[12.5px] text-muted">{number(row.items_count)} order(s)</span></> },
            { key: 'vendor', label: 'Vendor' },
            { key: 'period_end', label: 'Period', sort: 'period_end', render: (row) => `${date(row.period_start)} – ${date(row.period_end)}` },
            { key: 'net_amount', label: 'Amount', sort: 'net_amount', align: 'right', render: (row) => <b>{money(row.net_amount)}</b> },
            { key: 'created_at', label: 'Created', sort: 'created_at', wide: true, render: (row) => date(row.created_at) },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> },
          ]}
        />
      </div>
      {creating && <CreatePanel vendors={vendors} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); changed() }} />}
      {selected && <DetailPanel id={selected} onClose={() => setSelected(null)} onChanged={changed} />}
    </>
  )
}
