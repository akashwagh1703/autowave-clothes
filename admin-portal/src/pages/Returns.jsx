import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Button, Details, Loaded, PageHeader, SidePanel, Status } from '@ui/ui.jsx'
import { Input } from '@ui/form.jsx'
import { dateTime, money, options } from '@ui/lib.js'
import { useAction, useFetch, useForm, useList } from '@ui/hooks.js'
import { useFeedback, useSession } from '@ui/context.js'
import api from '../api.js'
import { REFERENCE_HINT } from './OrderDetail.jsx'

const STEPS = {
  approved: { label: 'Approve return', question: 'Approve this return?', body: 'The customer is told the return is approved.' },
  received: { label: 'Mark received', question: 'Has the parcel arrived?', body: 'Mark it received once the pieces are checked.' },
  rejected: { label: 'Reject', danger: true, question: 'Reject this return?', body: 'The customer is told the return is rejected. This cannot be undone.' },
}

function RefundForm({ record, onDone }) {
  const form = useForm({ amount: record.suggested_refund, reference: '' })
  const { reset } = form
  useEffect(() => reset({ amount: record.suggested_refund, reference: '' }), [record.suggested_refund, reset])
  const { confirm } = useFeedback()
  const save = form.submit(async (values) => {
    if (!(await confirm({ title: `Refund ${money(values.amount)}?`, body: `This closes return ${record.return_number} and tells the customer.`, action: 'Hold to refund', danger: true }))) return
    const response = await api.put(`/admin/returns/${record.id}`, { status: 'refunded', ...values })
    onDone(response.data.data, 'Refund recorded')
  }, (values) => ({
    amount: Number(values.amount) > 0 && Number(values.amount) <= Number(record.refundable) ? '' : `Enter an amount up to ${money(record.refundable)}.`,
    reference: record.needs_refund_reference && !values.reference.trim() ? 'Enter the refund reference.' : '',
  }))
  return (
    <form onSubmit={save} noValidate className="grid gap-4 rounded-lg border border-line bg-well p-4">
      <h3 className="text-[14.5px]">Refund the customer</h3>
      <Input label="Amount" required prefix="₹" type="number" step="0.01" min="0" hint={`Suggested from the price paid for these pieces, without shipping. Up to ${money(record.refundable)} is possible.`} {...form.bind('amount')} />
      {record.needs_refund_reference && <Input label="Refund reference" required hint={REFERENCE_HINT} {...form.bind('reference')} />}
      <Button type="submit" loading={form.saving} className="justify-self-start">Record refund</Button>
    </form>
  )
}

function ReturnPanel({ id, onClose, onChanged }) {
  const state = useFetch(api, id ? `/admin/returns/${id}` : null)
  const { busy, run } = useAction()
  const { confirm, toast } = useFeedback()
  const record = state.data?.id === id ? state.data : null

  function done(next, message) {
    state.setData(next)
    if (message) toast(message)
    onChanged()
  }
  async function move(status) {
    const step = STEPS[status]
    if (!(await confirm({ title: step.question, body: step.body, action: step.label, danger: step.danger }))) return
    const response = await run(status, () => api.put(`/admin/returns/${id}`, { status }), `Return ${status}`)
    if (response) done(response.data.data)
  }

  return (
    <SidePanel
      open={Boolean(id)}
      onClose={onClose}
      title={record ? `Return ${record.return_number}` : 'Return'}
      subtitle={record && <Status value={record.status} />}
      footer={record && record.next.some((status) => STEPS[status]) && [...record.next].reverse().filter((status) => STEPS[status]).map((status) => (
        <Button key={status} variant={STEPS[status].danger ? 'danger-soft' : 'primary'} loading={busy === status} disabled={Boolean(busy)} onClick={() => move(status)}>{STEPS[status].label}</Button>
      ))}
    >
      <Loaded state={{ ...state, data: record }}>{(data) => (
        <div className="grid gap-5">
          <Details items={[
            ['Order', <Link key="order" to={`/orders/${data.order_id}`} className="font-semibold text-teal-dark underline">{data.order_number}</Link>],
            ['Order total', money(data.order_total)],
            ['Customer', data.customer?.name],
            ['Mobile', data.customer?.mobile],
            ['Requested on', dateTime(data.created_at)],
            ['Reason', data.reason],
          ]} />
          {data.notes && <p className="rounded-lg bg-well px-3 py-2">{data.notes}</p>}
          <ul className="divide-y divide-line rounded-lg border border-line">
            {data.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 px-3 py-2.5"><span><b className="block">{item.product_name}</b><span className="text-[13px] text-muted">{item.variant_label} · {item.sku}</span></span><span className="tabular flex-none">{money(item.unit_price)} × {item.quantity}</span></li>
            ))}
          </ul>
          {data.refunds.map((refund) => <p key={refund.id} className="rounded-lg bg-good-soft px-3 py-2.5 font-medium text-good">{money(refund.amount)} refunded on {dateTime(refund.created_at)}{refund.provider_refund_id && ` · ${refund.provider_refund_id}`}</p>)}
          {data.next.includes('refunded') && <RefundForm record={data} onDone={done} />}
        </div>
      )}</Loaded>
    </SidePanel>
  )
}

export default function Returns() {
  const list = useList(api, '/admin/returns')
  const { refreshCounters } = useSession()
  const [selected, setSelected] = useState(null)
  return (
    <>
      <PageHeader title="Returns" subtitle="Approve, receive and refund customer returns" />
      <div className="panel">
        <FilterBar list={list} placeholder="Return, order, name or mobile" filters={[{ key: 'status', label: 'Status', items: options(['requested', 'approved', 'received', 'refunded', 'rejected']) }, { type: 'dates' }]} />
        <DataTable
          list={list}
          onRowClick={(row) => setSelected(row.id)}
          empty={{ icon: RotateCcw, title: 'No returns', body: 'Customers can ask for a return once an order is delivered.' }}
          columns={[
            { key: 'return_number', label: 'Return', render: (row) => <><b className="text-teal-dark">{row.return_number}</b><span className="block text-[12.5px] text-muted">Order {row.order_number}</span></> },
            { key: 'customer', label: 'Customer', render: (row) => <>{row.customer}<span className="tabular block text-[12.5px] text-muted">{row.mobile}</span></> },
            { key: 'reason', label: 'Reason' },
            { key: 'pieces', label: 'Pieces', align: 'right' },
            { key: 'created_at', label: 'Requested on', sort: 'created_at', render: (row) => dateTime(row.created_at) },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> },
          ]}
        />
      </div>
      <ReturnPanel id={selected} onClose={() => setSelected(null)} onChanged={() => { list.reload(); refreshCounters() }} />
    </>
  )
}
