import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Ban, Check, FileText, IndianRupee, MessageSquare, PackageCheck, Phone, Repeat, Store, Truck, Undo2, X } from 'lucide-react'
import { Badge, Button, HoldButton, Loaded, Modal, Notice, PageHeader, Panel, Status, Timeline } from '@ui/ui.jsx'
import { Input, Textarea } from '@ui/form.jsx'
import { ThreadList, ThreadPanel } from '@ui/Messages.jsx'
import { date, dateTime, humanize, money, plural, vendorOrderLabel } from '@ui/lib.js'
import { useAction, useFetch, useForm } from '@ui/hooks.js'
import { useFeedback, useSession } from '@ui/context.js'
import api from '../api.js'
import { CloseThread } from './Messages.jsx'
import { ApproveDialog, AssignDialog, ConfirmDispatchDialog, WithdrawDialog } from './OrderActions.jsx'

const AREA = { customer: 'Customer status', review: 'AutoWave review', vendor: 'Vendor' }
const ROLE = { admin: 'AutoWave', vendor: 'Vendor', customer: 'Customer' }

export function refundHint(order) {
  if (order?.payment_method === 'cod') return 'Return the cash or bank refund first, then paste its reference here.'
  const provider = order?.payments?.[0]?.provider
  if (provider === 'phonepe') return 'Refund the payment in the PhonePe dashboard first, then paste its refund ID here.'
  return 'Refund the payment in the Razorpay dashboard first, then paste its refund ID here.'
}

export const REFERENCE_HINT = 'Refund the payment in the gateway dashboard first, then paste its refund ID here.'

function CancelDialog({ order, open, onClose, onDone }) {
  const paid = Number(order.refundable) > 0
  const form = useForm({ reason: '', reference: '' })
  const save = form.submit(async (values) => {
    const response = await api.post(`/admin/orders/${order.id}/cancel`, values)
    onDone(response.data.data, 'Order cancelled')
  }, (values) => ({
    reason: values.reason.trim().length >= 3 ? '' : 'Enter a reason.',
    reference: paid && order.needs_refund_reference && !values.reference.trim() ? 'Enter the refund reference.' : '',
  }))
  return (
    <Modal open={open} onClose={onClose} title="Cancel this order?" width="xs" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Keep order</Button><HoldButton type="submit" disabled={form.saving}>Hold to cancel</HoldButton></>}>
      <div className="grid gap-4">
        <p className="text-muted">Reserved stock is released and vendors are told not to dispatch.{paid && <> A refund of <b className="text-ink">{money(order.refundable)}</b> is recorded.</>}</p>
        <Textarea label="Reason" required maxLength={180} {...form.bind('reason')} />
        {paid && order.needs_refund_reference && <Input label="Refund reference" required hint={refundHint(order)} {...form.bind('reference')} />}
      </div>
    </Modal>
  )
}

function RefundDialog({ order, open, onClose, onDone }) {
  const form = useForm({ amount: order.refundable, reason: '', reference: '' })
  const save = form.submit(async (values) => {
    const response = await api.post(`/admin/orders/${order.id}/refund`, values)
    onDone(response.data.data, 'Refund recorded')
  }, (values) => ({
    amount: Number(values.amount) > 0 && Number(values.amount) <= Number(order.refundable) ? '' : `Enter an amount up to ${money(order.refundable)}.`,
    reason: values.reason.trim().length >= 3 ? '' : 'Enter a reason.',
    reference: order.needs_refund_reference && !values.reference.trim() ? 'Enter the refund reference.' : '',
  }))
  return (
    <Modal open={open} onClose={onClose} title="Record a refund" subtitle={`${money(order.refundable)} can still be refunded`} width="xs" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button type="submit" loading={form.saving}>Record refund</Button></>}>
      <div className="grid gap-4">
        <Input label="Amount" required prefix="₹" type="number" step="0.01" min="0" {...form.bind('amount')} />
        <Textarea label="Reason" required maxLength={180} {...form.bind('reason')} />
        {order.needs_refund_reference && <Input label="Refund reference" required hint={refundHint(order)} {...form.bind('reference')} />}
      </div>
    </Modal>
  )
}

export default function OrderDetail() {
  const { id } = useParams()
  const state = useFetch(api, `/admin/orders/${id}`)
  const { toast, confirm } = useFeedback()
  const { refreshCounters } = useSession()
  const { busy, run } = useAction()
  const [dialog, setDialog] = useState('')
  const [row, setRow] = useState(null)
  const [thread, setThread] = useState(null)
  const ask = (name, supplierOrder) => { setRow(supplierOrder); setDialog(name) }

  function done(order, message) {
    state.setData(order)
    setDialog('')
    toast(message)
    refreshCounters()
  }
  async function act(name, path, question, message) {
    if (question && !(await confirm(question))) return
    const response = await run(name, () => api.post(path), message)
    if (response) { state.setData(response.data.data); refreshCounters() }
  }

  return (
    <Loaded state={state}>{(order) => {
      const address = order.shipping_address || {}
      const cancellation = order.conversations.find((item) => item.topic === 'cancellation' && item.status === 'open')
      const rejected = order.supplier_orders.some((item) => item.status === 'rejected')
      return (
        <>
          <PageHeader back="/orders" title={order.order_number} subtitle={<span className="flex flex-wrap items-center gap-2">{dateTime(order.created_at)}{order.review_status && <Status value={order.review_status} />}<Status value={order.status} label={`Customer sees: ${humanize(order.status)}`} /><Status value={order.payment_status} label={`${order.payment_status_label || (order.payment_status === 'paid' ? 'Paid' : 'Not paid')}${order.payment_method_label ? ` · ${order.payment_method_label}` : ''}`} /></span>}>
            {order.invoice_available && <Button variant="secondary" icon={FileText} onClick={() => window.open(`/orders/${order.id}/invoice`, '_blank')}>Invoice</Button>}
            {order.can_collect_cod && <Button variant="secondary" icon={IndianRupee} loading={busy === 'collect'} onClick={() => act('collect', `/admin/orders/${order.id}/collect-cod`, { title: 'Mark cash collected?', body: 'Use this after the customer has paid cash on delivery.', action: 'Mark collected' }, 'Cash on delivery marked collected')}>Mark COD collected</Button>}
            {Number(order.refundable) > 0 && <Button variant="secondary" icon={Undo2} onClick={() => setDialog('refund')}>Refund</Button>}
            {order.can_cancel && <Button variant="danger-soft" icon={Ban} onClick={() => setDialog('cancel')}>Cancel order</Button>}
          </PageHeader>

          <div className="grid gap-4">
            {cancellation && (
              <Notice tone="bad" title="The customer asked to cancel this order" action={<Button size="sm" variant="secondary" icon={MessageSquare} onClick={() => setThread({ id: cancellation.id })}>Read and reply</Button>}>Answer this before you approve or move the order.</Notice>
            )}
            {order.uncovered_items.length > 0 && (
              <Notice tone={order.review_status === 'action_required' ? 'bad' : 'warn'} title={order.review_status === 'action_required' ? 'Assign another vendor' : 'Review this order, then assign a vendor'} action={<Button size="sm" icon={Store} onClick={() => ask('assign', null)}>Assign vendor</Button>}>
                {rejected && 'A vendor rejected it, see the reason below. '}Without a vendor: {order.uncovered_items.map((item) => `${item.product_name} (${item.variant_label}) × ${item.quantity}`).join(', ')}.
              </Notice>
            )}
            {order.status === 'cancelled' && Number(order.refundable) > 0 && (
              <Notice title="This cancelled order still needs a refund" action={<Button size="sm" icon={Undo2} onClick={() => setDialog('refund')}>Refund {money(order.refundable)}</Button>}>The payment arrived after the order was cancelled.</Notice>
            )}

            <div className="grid items-start gap-4 xl:grid-cols-[1.75fr_1fr]">
              <div className="grid gap-4">
                <Panel title="Items" flush>
                  <ul className="divide-y divide-line">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex items-center gap-4 px-4 py-3">
                        <span className="min-w-0 flex-1"><b className="block">{item.product_name}</b><span className="text-[13px] text-muted">{item.variant_label} · {item.sku}</span></span>
                        <span className="tabular text-muted">{money(item.unit_price)} × {item.quantity}</span>
                        <b className="tabular w-20 text-right">{money(item.line_total)}</b>
                      </li>
                    ))}
                  </ul>
                  <dl className="ml-auto grid max-w-xs gap-1.5 border-t border-line px-4 py-3">
                    {[['Subtotal', order.subtotal], ['Discount', -order.discount_amount, order.coupon_code], ['Shipping', order.shipping_amount], ['Tax', order.tax_amount]].map(([label, value, note]) => (
                      <div key={label} className="flex justify-between text-muted"><dt>{label}{note && ` (${note})`}</dt><dd className="tabular">{money(value)}</dd></div>
                    ))}
                    <div className="flex justify-between border-t border-line pt-2 text-[15.5px] font-bold"><dt>Total</dt><dd className="tabular">{money(order.grand_total)}</dd></div>
                    {Number(order.refunded_total) > 0 && <div className="flex justify-between font-semibold text-danger"><dt>Refunded</dt><dd className="tabular">{money(order.refunded_total)}</dd></div>}
                  </dl>
                </Panel>

                <Panel title="Vendor fulfilment" flush>
                  {order.supplier_orders.length === 0 && <p className="p-4 text-muted">{order.uncovered_items.length > 0 ? 'No vendor has seen this order. Assign one after your review.' : 'You can assign a vendor after payment, or after a cash on delivery order is placed.'}</p>}
                  <ul className="divide-y divide-line">
                    {order.supplier_orders.map((row) => {
                      const unchecked = row.status === 'dispatched' && !row.shipment?.confirmed_at
                      return (
                        <li key={row.id} className="grid gap-2 p-4">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <span className="min-w-0 flex-1 basis-48"><b className="block">{row.vendor}</b><span className="text-[13px] text-muted">{row.supplier_order_number} · cost {money(row.supplier_cost_total)}</span></span>
                            {row.overdue && <Badge tone="bad">Overdue</Badge>}
                            <Status value={row.status} label={vendorOrderLabel(row.status, 'admin')} />
                          </div>
                          {row.status === 'accepted' && <p className="text-[13.5px] font-medium text-warn">The vendor approved this on {dateTime(row.accepted_at)}. They cannot pack until you approve.</p>}
                          {unchecked && <p className="text-[13.5px] font-medium text-warn">Check the tracking details. The customer does not see this parcel yet.</p>}
                          <p className="text-[13.5px]">{row.items.map((item) => `${item.name} (${item.variant}) × ${item.quantity}`).join(', ')}</p>
                          {row.shipment?.tracking_number && <p className="flex items-center gap-2 text-[13px] text-muted"><Truck size={15} />{row.shipment.courier_name} · {row.shipment.tracking_number}{row.shipment.delivered_at && ` · delivered ${date(row.shipment.delivered_at)}`}</p>}
                          {row.rejection_reason && <p className="text-[13px] text-danger">Reason: {row.rejection_reason}</p>}
                          {row.instructions && <p className="text-[13px] text-muted">Your instructions: {row.instructions}</p>}
                          <p className="text-[12.5px] text-muted">{[row.assigned_at && `Assigned ${dateTime(row.assigned_at)}`, row.approved_at && `Approved ${dateTime(row.approved_at)}`, row.dispatch_due_at && `Dispatch by ${dateTime(row.dispatch_due_at)}`].filter(Boolean).join(' · ')}</p>
                          <div className="flex flex-wrap gap-2">
                            {row.status === 'accepted' && <Button size="sm" icon={Check} onClick={() => ask('approve', row)}>Approve</Button>}
                            {row.status === 'accepted' && <Button size="sm" variant="danger-soft" icon={X} onClick={() => ask('withdraw', row)}>Decline</Button>}
                            {unchecked && <Button size="sm" icon={Truck} onClick={() => ask('confirm', row)}>Check and inform customer</Button>}
                            {row.status === 'dispatched' && !unchecked && (
                              <Button size="sm" icon={PackageCheck} loading={busy === `deliver-${row.id}`} onClick={() => act(`deliver-${row.id}`, `/admin/supplier-orders/${row.id}/deliver`, { title: 'Mark as delivered?', body: 'The customer is notified and the vendor can be paid for this order.', action: 'Mark delivered' }, 'Marked as delivered')}>Mark delivered</Button>
                            )}
                            {row.can_move && <Button size="sm" variant="secondary" icon={Repeat} onClick={() => ask('move', row)}>Move to another vendor</Button>}
                            {row.can_move && row.status !== 'accepted' && <Button size="sm" variant="ghost" icon={Undo2} onClick={() => ask('withdraw', row)}>Take back</Button>}
                            <Button size="sm" variant="ghost" icon={MessageSquare} onClick={() => setThread({ draft: { channel: 'vendor', supplier_order_id: row.id }, title: `Message ${row.vendor}` })}>Message vendor</Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </Panel>
              </div>

              <div className="grid gap-4">
                <Panel title="Customer">
                  <b>{order.user?.name}</b>
                  <p className="mt-1 flex items-center gap-2 text-muted"><Phone size={14} />{address.mobile || order.user?.mobile}</p>
                  <address className="mt-3 border-t border-line pt-3 not-italic">
                    {[address.recipient_name, address.line1, address.line2, address.landmark, [address.city, address.state, address.pincode].filter(Boolean).join(', ')].filter(Boolean).map((line) => <span key={line} className="block">{line}</span>)}
                  </address>
                  {order.customer_note && <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[13.5px] text-warn">“{order.customer_note}”</p>}
                </Panel>
                <Panel title="Payment and refunds">
                  <ul className="grid gap-3">
                    {order.payments.map((payment) => (
                      <li key={payment.id} className="flex items-start gap-3"><IndianRupee size={16} className="mt-1 flex-none text-muted" /><span className="min-w-0 flex-1"><b>{money(payment.amount)}</b> <Status value={payment.status} /><span className="block text-[12.5px] break-all text-muted">{humanize(payment.provider)} · {payment.provider_payment_id || payment.provider_order_id || 'No reference'}</span></span></li>
                    ))}
                    {order.refunds.map((refund) => (
                      <li key={`r${refund.id}`} className="flex items-start gap-3"><Undo2 size={16} className="mt-1 flex-none text-danger" /><span className="min-w-0 flex-1"><b>{money(refund.amount)} refunded</b><span className="block text-[12.5px] text-muted">{refund.reason} · {date(refund.created_at)}{refund.provider_refund_id && ` · ${refund.provider_refund_id}`}</span></span></li>
                    ))}
                    {order.returns.map((item) => (
                      <li key={`t${item.id}`}><Link to={`/returns?q=${item.return_number}`} className="flex items-center gap-2 font-semibold text-teal-dark">Return {item.return_number}<Status value={item.status} /></Link></li>
                    ))}
                  </ul>
                </Panel>
                <Panel title="Messages" action={<Button size="sm" variant="ghost" icon={MessageSquare} onClick={() => setThread({ draft: { channel: 'customer', order_id: order.id }, title: `Message ${order.user?.name || 'customer'}` })}>Message customer</Button>}>
                  <ThreadList items={order.conversations} onOpen={(item) => setThread({ id: item.id })} empty="No messages about this order." />
                </Panel>
                <Panel title={`Activity (${plural(order.history.length, 'step')})`}>
                  <div className="max-h-[560px] overflow-y-auto">
                    <Timeline items={order.history.map((entry) => ({
                      key: entry.id,
                      title: `${entry.area === 'vendor' ? entry.reference || AREA.vendor : AREA[entry.area]}: ${entry.area === 'vendor' ? vendorOrderLabel(entry.to_status, 'admin') : humanize(entry.to_status)}`,
                      body: entry.note,
                      time: `${dateTime(entry.created_at)}${entry.by ? ` · ${entry.by} (${ROLE[entry.by_type] || entry.by_type})` : ''}`,
                    }))} />
                  </div>
                </Panel>
              </div>
            </div>
          </div>
          {dialog === 'assign' && <AssignDialog order={order} onClose={() => setDialog('')} onDone={done} />}
          {dialog === 'move' && <AssignDialog order={order} from={row} onClose={() => setDialog('')} onDone={done} />}
          {dialog === 'approve' && <ApproveDialog row={row} onClose={() => setDialog('')} onDone={done} />}
          {dialog === 'withdraw' && <WithdrawDialog row={row} onClose={() => setDialog('')} onDone={done} />}
          {dialog === 'confirm' && <ConfirmDispatchDialog row={row} onClose={() => setDialog('')} onDone={done} />}
          {thread && (
            <ThreadPanel key={thread.id || JSON.stringify(thread.draft)} api={api} base="/admin/messages" thread={thread} onClose={() => setThread(null)} onChanged={() => { state.reload(); refreshCounters() }}
              actions={(data, setData) => <CloseThread data={data} onClosed={(next) => { setData(next); state.reload(); refreshCounters() }} />} />
          )}
          {dialog === 'cancel' && <CancelDialog order={order} open onClose={() => setDialog('')} onDone={done} />}
          {dialog === 'refund' && <RefundDialog order={order} open onClose={() => setDialog('')} onDone={done} />}
        </>
      )
    }}</Loaded>
  )
}
