import { Link } from 'react-router-dom'
import { Check, Send, Truck } from 'lucide-react'
import { Button, Modal } from '@ui/ui.jsx'
import { Input, Select, Textarea } from '@ui/form.jsx'
import { money, plural } from '@ui/lib.js'
import { useForm } from '@ui/hooks.js'
import api from '../api.js'

const vendorLabel = (option) => `${option.vendor} · ${option.available} free · ${money(option.cost)} each${option.rejected_before ? ' · rejected this before' : ''}`

/** Admin picks the vendor for each item. With `from`, the order is first taken back from that vendor. */
export function AssignDialog({ order, from, onClose, onDone }) {
  const items = from
    ? from.items.map((item) => ({ id: item.order_item_id, name: item.name, variant: item.variant, quantity: item.quantity }))
    : order.uncovered_items.map((item) => ({ id: item.id, name: item.product_name, variant: item.variant_label, quantity: item.quantity }))
  const choices = (id) => (order.vendor_options[id] || []).filter((option) => option.vendor_id !== from?.vendor_id)
  const usable = (id) => choices(id).filter((option) => option.enough_stock)
  const form = useForm({ ...Object.fromEntries(items.map((item) => [`v${item.id}`, String(usable(item.id)[0]?.vendor_id || '')])), instructions: from?.instructions || '', reason: '' })
  const { values } = form
  const picked = items.filter((item) => values[`v${item.id}`])
  const cost = picked.reduce((sum, item) => sum + Number(choices(item.id).find((option) => String(option.vendor_id) === values[`v${item.id}`])?.cost || 0) * item.quantity, 0)
  const vendors = new Set(picked.map((item) => values[`v${item.id}`])).size

  const save = form.submit(async () => {
    const body = { items: picked.map((item) => ({ order_item_id: item.id, vendor_id: Number(values[`v${item.id}`]) })), instructions: values.instructions.trim() || null }
    const response = from
      ? await api.post(`/admin/supplier-orders/${from.id}/reassign`, { ...body, reason: values.reason })
      : await api.post(`/admin/orders/${order.id}/assign`, body)
    onDone(response.data.data, `Sent to ${plural(vendors, 'vendor')}`)
  }, () => ({
    ...(from ? Object.fromEntries(items.map((item) => [`v${item.id}`, values[`v${item.id}`] ? '' : 'Choose a vendor.'])) : {}),
    ...(picked.length ? {} : { [`v${items[0].id}`]: 'Choose a vendor.' }),
    reason: from && values.reason.trim().length < 3 ? 'Enter a reason.' : '',
  }))

  return (
    <Modal open onClose={onClose} title={from ? 'Move to another vendor' : 'Assign a vendor'} subtitle={from ? `${from.vendor} loses this order` : 'The vendor is asked to approve or reject the order'} locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button type="submit" icon={Send} loading={form.saving} disabled={!picked.length}>Send to vendor</Button></>}>
      <div className="grid gap-4">
        {items.map((item) => {
          const short = choices(item.id).filter((option) => !option.enough_stock)
          const available = usable(item.id)
          return (
            <div key={item.id} className="rounded-lg border border-line p-3.5">
              <p className="mb-2.5"><b>{item.name}</b> <span className="text-muted">{item.variant} × {item.quantity}</span></p>
              {available.length > 0
                ? <Select label="Vendor" placeholder="Choose later" items={available.map((option) => ({ value: String(option.vendor_id), label: vendorLabel(option) }))} {...form.bind(`v${item.id}`)} />
                : <p className="text-[13.5px] text-danger">No {from ? 'other ' : ''}vendor has enough stock. Add stock or link a vendor in <Link className="font-semibold underline" to="/vendor-products">Vendor stock</Link>.</p>}
              {short.length > 0 && <p className="mt-2 text-[12.5px] text-muted">Not enough stock: {short.map((option) => `${option.vendor} (${option.available})`).join(', ')}</p>}
            </div>
          )
        })}
        {from && <Textarea label="Reason" required rows={2} maxLength={180} hint={`${from.vendor} sees this.`} {...form.bind('reason')} />}
        <Textarea label="Instructions for the vendor" rows={2} maxLength={500} hint="Optional. Do not include the customer's phone number." {...form.bind('instructions')} />
        {cost > 0 && <p className="flex justify-between border-t border-line pt-3"><span className="text-muted">Vendor cost</span><b className="tabular">{money(cost)}</b></p>}
      </div>
    </Modal>
  )
}

/** Admin's final approval. */
export function ApproveDialog({ row, onClose, onDone }) {
  const form = useForm({ instructions: row.instructions || '' })
  const save = form.submit(async (values) => {
    const response = await api.post(`/admin/supplier-orders/${row.id}/approve`, { instructions: values.instructions.trim() || null })
    onDone(response.data.data, 'Approved. The vendor can start packing.')
  })
  return (
    <Modal open onClose={onClose} title="Give final approval?" subtitle={`${row.vendor} · ${money(row.supplier_cost_total)}`} width="xs" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Not yet</Button><Button type="submit" icon={Check} loading={form.saving}>Approve order</Button></>}>
      <div className="grid gap-4">
        <p className="text-muted">The vendor gets the delivery address and can pack. Their dispatch time starts now, and the customer sees that the order is being prepared.</p>
        <Textarea label="Instructions for the vendor" rows={2} maxLength={500} {...form.bind('instructions')} />
      </div>
    </Modal>
  )
}

/** Turns down a vendor's approval, or takes the order back later. */
export function WithdrawDialog({ row, onClose, onDone }) {
  const declining = row.status === 'accepted'
  const form = useForm({ reason: '' })
  const save = form.submit(async (values) => {
    const response = await api.post(`/admin/supplier-orders/${row.id}/withdraw`, values)
    onDone(response.data.data, declining ? 'Vendor approval declined' : 'Order taken back')
  }, (values) => ({ reason: values.reason.trim().length >= 3 ? '' : 'Enter a reason.' }))
  return (
    <Modal open onClose={onClose} title={declining ? 'Decline this vendor?' : 'Take this order back?'} subtitle={row.vendor} width="xs" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Keep vendor</Button><Button type="submit" variant="danger" loading={form.saving}>{declining ? 'Decline' : 'Take back'}</Button></>}>
      <div className="grid gap-4">
        <p className="text-muted">The reserved stock is released and the order returns to you for another vendor.</p>
        <Textarea label="Reason" required maxLength={180} hint="The vendor sees this." {...form.bind('reason')} />
      </div>
    </Modal>
  )
}

/** Admin checks the courier details before the customer sees them. */
export function ConfirmDispatchDialog({ row, onClose, onDone }) {
  const form = useForm({ courier_name: row.shipment?.courier_name || '', tracking_number: row.shipment?.tracking_number || '' })
  const save = form.submit(async (values) => {
    const response = await api.post(`/admin/supplier-orders/${row.id}/confirm-dispatch`, values)
    onDone(response.data.data, 'Customer informed')
  }, (values) => ({
    courier_name: values.courier_name.trim().length >= 2 ? '' : 'Enter the courier name.',
    tracking_number: /^[A-Za-z0-9/-]{4,60}$/.test(values.tracking_number.trim()) ? '' : 'Enter a valid tracking number.',
  }))
  return (
    <Modal open onClose={onClose} title="Check dispatch details" subtitle={`Sent by ${row.vendor}`} width="xs" locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Not yet</Button><Button type="submit" icon={Truck} loading={form.saving}>Confirm and inform customer</Button></>}>
      <div className="grid gap-4">
        <Input label="Courier" required maxLength={80} {...form.bind('courier_name')} />
        <Input label="Tracking number" required maxLength={60} hint="Correct it here if the vendor made a mistake." {...form.bind('tracking_number')} />
      </div>
    </Modal>
  )
}
