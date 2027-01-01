import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Check, MessageSquare, PackageCheck, PackageOpen, Printer, Truck, X } from 'lucide-react'
import { Button, HoldButton, Loaded, Modal, Notice, PageHeader, Panel, Status, Timeline } from '@ui/ui.jsx'
import { Input, Select, Textarea } from '@ui/form.jsx'
import { ThreadPanel } from '@ui/Messages.jsx'
import { dateTime, humanize, money, options, vendorOrderLabel } from '@ui/lib.js'
import { useAction, useFetch, useForm } from '@ui/hooks.js'
import { useFeedback, useSession } from '@ui/context.js'
import api from '../api.js'

const STEPS = ['assigned', 'accepted', 'approved', 'packing', 'ready_to_dispatch', 'dispatched', 'delivered']
const STEP_LABELS = ['New', 'You approved', 'AutoWave approved', 'Packing', 'Ready', 'Dispatched', 'Delivered']
const REASONS = ['Out of stock', 'Cannot dispatch in time', 'Quality problem', 'Other']

function Progress({ status }) {
  const current = STEPS.indexOf(status)
  if (current < 0) return null
  return (
    <ol className="no-print panel grid grid-cols-7 px-2 py-4" aria-label="Order progress">
      {STEP_LABELS.map((label, index) => {
        const done = index < current || status === 'delivered'
        return (
          <li key={label} className="relative grid justify-items-center gap-1.5 text-center" aria-current={index === current ? 'step' : undefined}>
            {index > 0 && <span className={`absolute top-[13px] right-1/2 left-[-50%] h-0.5 ${index <= current ? 'bg-night' : 'bg-line'}`} />}
            <span className={`relative grid h-7 w-7 place-items-center rounded-full text-[12.5px] font-bold ${done ? 'bg-night text-white' : index === current ? 'bg-surface text-night ring-2 ring-teal' : 'bg-well text-muted'}`}>{done ? <Check size={15} /> : index + 1}</span>
            <span className={`text-[13px] leading-tight max-sm:sr-only ${index === current ? 'font-bold' : 'text-muted'}`}>{label}</span>
          </li>
        )
      })}
      <li className="col-span-7 mt-2 text-center text-[13px] font-bold sm:hidden" aria-hidden="true">{STEP_LABELS[current]}</li>
    </ol>
  )
}

function RejectDialog({ order, onClose, onDone }) {
  const form = useForm({ choice: REASONS[0], details: '' })
  const { values } = form
  const save = form.submit(async () => {
    const reason = values.choice === 'Other' ? values.details.trim() : [values.choice, values.details.trim()].filter(Boolean).join(': ')
    const response = await api.post(`/vendor/orders/${order.id}/reject`, { reason: reason.slice(0, 180) })
    onDone(response.data)
  }, () => ({ details: values.choice === 'Other' && values.details.trim().length < 3 ? 'Tell us the reason.' : '' }))
  return (
    <Modal open onClose={onClose} title="Reject this order?" width="xs" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Keep order</Button><HoldButton type="submit" disabled={form.saving}>Hold to reject</HoldButton></>}>
      <div className="grid gap-4">
        <p className="text-muted">The order goes back to AutoWave, who will arrange another vendor.</p>
        <Select label="Reason" items={REASONS.map((value) => ({ value, label: value }))} {...form.bind('choice')} />
        <Textarea label="Details" required={values.choice === 'Other'} maxLength={140} {...form.bind('details')} />
      </div>
    </Modal>
  )
}

function DispatchDialog({ order, onClose, onDone }) {
  const form = useForm({ courier_name: '', tracking_number: '' })
  const save = form.submit(async (values) => {
    const response = await api.post(`/vendor/orders/${order.id}/dispatch`, values)
    onDone(response.data)
  }, (values) => ({
    courier_name: values.courier_name.trim().length >= 2 ? '' : 'Enter the courier name.',
    tracking_number: /^[A-Za-z0-9/-]{4,60}$/.test(values.tracking_number.trim()) ? '' : 'Enter the tracking number from the courier receipt.',
  }))
  return (
    <Modal open onClose={onClose} title="Confirm dispatch" subtitle={order.supplier_order_number} width="xs" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Not yet</Button><Button type="submit" icon={Truck} loading={form.saving}>Confirm dispatch</Button></>}>
      <div className="grid gap-4">
        <Input label="Courier" required list="couriers" maxLength={80} {...form.bind('courier_name')} />
        <datalist id="couriers">{['Delhivery', 'Blue Dart', 'DTDC', 'India Post', 'Ecom Express', 'Xpressbees', 'Shadowfax'].map((name) => <option key={name} value={name} />)}</datalist>
        <Input label="Tracking number" required maxLength={60} autoCapitalize="characters" {...form.bind('tracking_number')} />
        <p className="text-[13px] text-muted">AutoWave checks these details and informs the customer. Your stock is reduced.</p>
      </div>
    </Modal>
  )
}

export default function OrderDetail() {
  const { id } = useParams()
  const state = useFetch(api, `/vendor/orders/${id}`)
  const { toast } = useFeedback()
  const { refreshCounters, user } = useSession()
  const { busy, run } = useAction()
  const [dialog, setDialog] = useState('')

  function done(body) {
    state.setData(body.data)
    setDialog('')
    toast(body.message)
    refreshCounters()
  }
  async function step(name) {
    const response = await run(name, () => api.post(`/vendor/orders/${id}/${name}`))
    if (response) { state.setData(response.data.data); refreshCounters() }
  }

  return (
    <Loaded state={state}>{(order) => {
      const open = ['packing', 'ready_to_dispatch'].includes(order.status)
      const { delivery } = order
      const dispatchButton = <Button key="dispatch" variant={order.status === 'ready_to_dispatch' ? 'primary' : 'secondary'} icon={Truck} disabled={Boolean(busy)} onClick={() => setDialog('dispatch')}>Dispatch</Button>
      return (
        <>
          <PageHeader back="/orders" title={order.supplier_order_number} subtitle={<span className="flex flex-wrap items-center gap-2"><Status value={order.status} label={vendorOrderLabel(order.status, 'vendor')} />Received {dateTime(order.created_at)}</span>}>
            {order.status === 'assigned' && <Button variant="danger-soft" icon={X} disabled={Boolean(busy)} onClick={() => setDialog('reject')}>Reject</Button>}
            <Button variant="secondary" icon={MessageSquare} onClick={() => setDialog('message')}>Message AutoWave</Button>
            {delivery?.recipient_name && <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Packing slip</Button>}
            {open && order.status !== 'ready_to_dispatch' && dispatchButton}
            {order.status === 'assigned' && <Button icon={Check} loading={busy === 'accept'} onClick={() => step('accept')}>Approve order</Button>}
            {order.status === 'approved' && <Button icon={PackageOpen} loading={busy === 'packing'} onClick={() => step('packing')}>Start packing</Button>}
            {order.status === 'packing' && <Button icon={PackageCheck} loading={busy === 'ready'} onClick={() => step('ready')}>Mark ready</Button>}
            {order.status === 'ready_to_dispatch' && dispatchButton}
          </PageHeader>
          <div className="grid gap-4">
            <Progress status={order.status} />
            {order.status === 'accepted' && <Notice tone="info" title="Waiting for AutoWave">You approved this order. Please do not pack it yet. You get the delivery address once AutoWave confirms.</Notice>}
            {order.instructions && !['rejected', 'cancelled'].includes(order.status) && <Notice tone="teal" title="Instructions from AutoWave"><span className="whitespace-pre-line">{order.instructions}</span></Notice>}
            {order.overdue && <div className="no-print"><Notice tone="bad" title="This order is overdue">It should have been dispatched by {dateTime(order.dispatch_due_at)}.</Notice></div>}
            {['rejected', 'cancelled'].includes(order.status) && <Notice tone="plain" title={`This order was ${order.status}. Do not dispatch it.`}>{order.rejection_reason}</Notice>}
            <div className="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
              <Panel title={`Items to pack (${order.pieces})`} flush>
                <ul className="divide-y divide-line">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-4 px-4 py-3.5">
                      <span className="tabular grid h-10 w-10 flex-none place-items-center rounded-lg bg-teal-soft text-[16px] font-bold text-teal-dark">{item.quantity}</span>
                      <span className="min-w-0 flex-1"><b className="block">{item.name}</b><span className="text-[13px] text-muted">{item.variant} · {item.sku}</span></span>
                      <span className="no-print tabular text-muted">{money(item.cost)} each</span>
                    </li>
                  ))}
                </ul>
                <p className="no-print flex justify-between border-t border-line px-4 py-3"><span className="text-muted">You earn</span><b className="tabular text-[16px]">{money(order.settlement_amount)}</b></p>
              </Panel>
              <div className="grid gap-4">
                {delivery && (
                  <Panel title="Ship to">
                    {delivery.recipient_name && <b className="text-[15.5px]">{delivery.recipient_name}</b>}
                    <address className="mt-1 not-italic">{[delivery.line1, delivery.line2, delivery.landmark, `${delivery.city || ''}, ${delivery.state || ''} ${delivery.pincode || ''}`].filter(Boolean).map((line) => <span key={line} className="block">{line}</span>)}</address>
                    {order.label_phone && <p className="mt-2">Contact on label: AutoWave Clothes, {order.label_phone}</p>}
                    <p className="mt-3 border-t border-line pt-3 text-[13px] text-muted">{delivery.recipient_name ? `Dispatch by ${dateTime(order.dispatch_due_at)}. Use AutoWave or plain packaging. Send questions to AutoWave, never to the customer.` : order.status === 'delivered' ? 'Delivered. The full address is no longer shown.' : 'The full address appears after AutoWave confirms the order.'}</p>
                    <p className="mt-2 hidden text-[13px] print:block">Packed by {user.title} for AutoWave Clothes</p>
                  </Panel>
                )}
                {order.shipment && (
                  <Panel title="Shipment" className="no-print">
                    <p><b>{order.shipment.courier_name}</b><span className="block break-all text-muted">{order.shipment.tracking_number}</span></p>
                    <div className="mt-4"><Timeline items={[...order.shipment.events].reverse().map((event) => ({ key: event.id, title: humanize(event.status), body: event.description, time: dateTime(event.occurred_at) }))} /></div>
                  </Panel>
                )}
              </div>
            </div>
          </div>
          {dialog === 'message' && <ThreadPanel api={api} base="/vendor/messages" thread={{ draft: { supplier_order_id: order.id }, title: 'Message AutoWave' }} topics={options(['order', 'stock', 'return', 'other'])} onClose={() => setDialog('')} onChanged={refreshCounters} />}
          {dialog === 'reject' && <RejectDialog order={order} onClose={() => setDialog('')} onDone={done} />}
          {dialog === 'dispatch' && <DispatchDialog order={order} onClose={() => setDialog('')} onDone={done} />}
        </>
      )
    }}</Loaded>
  )
}
