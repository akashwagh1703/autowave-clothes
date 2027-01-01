import { useState } from 'react'
import { Pencil, Plus, TicketPercent, Trash2 } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ActionMenu, Badge, Button, PageHeader, SidePanel } from '@ui/ui.jsx'
import { Input, Select, Toggle } from '@ui/form.jsx'
import { date, money, number, toDateInput } from '@ui/lib.js'
import { useAction, useForm, useList } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const BLANK = { code: '', name: '', discount_type: 'percent', discount_value: '', min_order_amount: '', max_discount_amount: '', usage_limit: '', per_customer_limit: 1, starts_at: '', ends_at: '', is_active: true }
const offer = (row) => (row.discount_type === 'percent' ? `${Number(row.discount_value)}% off` : `${money(row.discount_value)} off`)

function CouponForm({ record, onClose, onSaved }) {
  const form = useForm(record.id ? { ...record, starts_at: toDateInput(record.starts_at), ends_at: toDateInput(record.ends_at) } : BLANK)
  const { toast } = useFeedback()
  const { values } = form
  const percent = values.discount_type === 'percent'
  const save = form.submit(async (data) => {
    const body = Object.fromEntries(Object.keys(BLANK).map((key) => [key, data[key] === '' ? null : data[key]]))
    const response = record.id ? await api.put(`/admin/coupons/${record.id}`, body) : await api.post('/admin/coupons', body)
    toast(response.data.message)
    onSaved()
  }, (data) => ({
    code: /^[A-Za-z0-9_-]{3,40}$/.test(data.code.trim()) ? '' : 'Use 3 to 40 letters, numbers, dashes or underscores.',
    name: data.name.trim() ? '' : 'Enter a name.',
    discount_value: Number(data.discount_value) > 0 && (!percent || Number(data.discount_value) <= 100) ? '' : percent ? 'Enter a percentage from 1 to 100.' : 'Enter an amount.',
    ends_at: data.starts_at && data.ends_at && data.ends_at < data.starts_at ? 'The end date must be after the start date.' : '',
  }))

  return (
    <SidePanel open onClose={onClose} title={record.id ? `Edit ${record.code}` : 'Add coupon'} width={480} locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={form.saving}>{record.id ? 'Save changes' : 'Add coupon'}</Button></>}>
      <div className="grid grid-cols-2 items-start gap-4">
        <Input label="Coupon code" required maxLength={40} className="col-span-2" placeholder="WELCOME10" {...form.bind('code')} onChange={(event) => form.set('code', event.target.value.toUpperCase())} />
        <Input label="Name" required maxLength={120} className="col-span-2" placeholder="Welcome offer" {...form.bind('name')} />
        <Select label="Discount type" items={[{ value: 'percent', label: 'Percentage' }, { value: 'flat', label: 'Fixed amount' }]} {...form.bind('discount_type')} />
        <Input label={percent ? 'Percentage' : 'Amount'} required prefix={percent ? '%' : '₹'} type="number" min="0" step="0.01" {...form.bind('discount_value')} />
        <Input label="Minimum order" prefix="₹" type="number" min="0" step="0.01" placeholder="None" {...form.bind('min_order_amount')} />
        <Input label="Largest discount" prefix="₹" type="number" min="0" step="0.01" placeholder="No limit" {...form.bind('max_discount_amount')} />
        <Input label="Total uses" type="number" min="1" placeholder="No limit" {...form.bind('usage_limit')} />
        <Input label="Uses per customer" type="number" min="1" {...form.bind('per_customer_limit')} />
        <Input label="Starts on" type="date" {...form.bind('starts_at')} />
        <Input label="Ends on" type="date" hint="Works until midnight" {...form.bind('ends_at')} />
        <div className="col-span-2"><Toggle label="Coupon is on" {...form.toggle('is_active')} /></div>
        <p className="col-span-2 rounded-lg bg-info-soft px-3 py-2.5 text-[13px] text-info">A coupon never takes a piece below the lowest allowed selling price, so the real discount can be smaller than the one entered here.</p>
      </div>
    </SidePanel>
  )
}

function state(row) {
  if (!row.is_active) return <Badge>Off</Badge>
  if (row.ends_at && new Date(row.ends_at) < new Date()) return <Badge tone="bad">Expired</Badge>
  if (row.starts_at && new Date(row.starts_at) > new Date()) return <Badge tone="info">Scheduled</Badge>
  return <Badge tone="good">Active</Badge>
}

export default function Coupons() {
  const list = useList(api, '/admin/coupons')
  const [editing, setEditing] = useState(null)
  const { run } = useAction()
  const { confirm } = useFeedback()

  async function remove(row) {
    if (!(await confirm({ title: `Delete ${row.code}?`, body: 'Customers can no longer use this code.', action: 'Delete', danger: true }))) return
    if (await run('delete', () => api.delete(`/admin/coupons/${row.id}`))) list.reload()
  }
  async function toggle(row, active) {
    if (await run('toggle', () => api.put(`/admin/coupons/${row.id}`, { is_active: active }), `${row.code} is ${active ? 'on' : 'off'}`)) list.reload()
  }

  return (
    <>
      <PageHeader title="Coupons" subtitle="Discount codes customers enter at checkout"><Button icon={Plus} onClick={() => setEditing({})}>Add coupon</Button></PageHeader>
      <div className="panel">
        <FilterBar list={list} placeholder="Code or name" filters={[{ key: 'state', label: 'Status', items: [{ value: 'active', label: 'Active' }, { value: 'expired', label: 'Expired' }, { value: 'disabled', label: 'Off' }] }]} />
        <DataTable
          list={list}
          onRowClick={setEditing}
          empty={{ icon: TicketPercent, title: 'No coupons yet', children: <Button icon={Plus} onClick={() => setEditing({})}>Add coupon</Button> }}
          columns={[
            { key: 'code', label: 'Coupon', sort: 'code', render: (row) => <><b className="text-teal-dark">{row.code}</b><span className="block text-[12.5px] text-muted">{row.name}</span></> },
            { key: 'offer', label: 'Discount', render: (row) => <><b>{offer(row)}</b>{Number(row.min_order_amount) > 0 && <span className="block text-[12.5px] text-muted">Orders from {money(row.min_order_amount)}</span>}</> },
            { key: 'usages_count', label: 'Used', sort: 'usages_count', align: 'right', render: (row) => `${number(row.usages_count)}${row.usage_limit ? ` of ${number(row.usage_limit)}` : ''}` },
            { key: 'ends_at', label: 'Valid until', sort: 'ends_at', render: (row) => (row.ends_at ? date(row.ends_at) : 'No end date') },
            { key: 'state', label: 'Status', render: state },
            { key: 'is_active', label: 'On', render: (row) => <Toggle compact label={`Turn ${row.code} on or off`} checked={row.is_active} onChange={(checked) => toggle(row, checked)} /> },
          ]}
          actions={(row) => <ActionMenu label={`Actions for ${row.code}`} items={[{ icon: Pencil, label: 'Edit', onClick: () => setEditing(row) }, row.usages_count === 0 && { icon: Trash2, label: 'Delete', danger: true, onClick: () => remove(row) }]} />}
        />
      </div>
      {editing && <CouponForm record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
