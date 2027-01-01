import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ban, Boxes, CheckCircle2, Pencil, Plus, ShoppingBag, Store } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ActionMenu, Button, Loaded, PageHeader, SidePanel, Status, Thumb } from '@ui/ui.jsx'
import { ImageUpload, Input, Textarea } from '@ui/form.jsx'
import { number, options } from '@ui/lib.js'
import { useAction, useFetch, useForm, useList } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const FIELDS = {
  business_name: '', legal_name: '', gstin: '', contact_name: '', email: '', mobile: '', password: '',
  pickup_line1: '', pickup_line2: '', pickup_city: '', pickup_state: '', pickup_pincode: '',
  dispatch_sla_hours: 48, settlement_cycle_days: 15, return_window_days: 7, packaging_rules: 'Use AutoWave branded or plain packaging only.', notes: '',
}
const STEPS = ['Business', 'Contact', 'Pickup', 'Terms', 'Review']

function problemsFor(step, values, vendor) {
  const problems = {}
  if (step === 0 || step === 4) {
    if (values.business_name.trim().length < 2) problems.business_name = 'Enter the business name.'
    if (values.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(values.gstin)) problems.gstin = 'Enter a valid 15-character GSTIN.'
  }
  if (step === 1 || step === 4) {
    if (values.contact_name.trim().length < 2) problems.contact_name = 'Enter the contact name.'
    if (!/^\S+@\S+\.\S+$/.test(values.email)) problems.email = 'Enter a valid email.'
    if (!/^[6-9]\d{9}$/.test(values.mobile)) problems.mobile = 'Enter a valid 10-digit Indian mobile number.'
    if (!((vendor && !values.password) || values.password.length >= 8)) problems.password = 'Use at least 8 characters.'
  }
  if (step === 2 || step === 4) {
    if (values.pickup_line1.trim().length < 3) problems.pickup_line1 = 'Enter the pickup address.'
    if (values.pickup_city.trim().length < 2) problems.pickup_city = 'Enter the city.'
    if (values.pickup_state.trim().length < 2) problems.pickup_state = 'Enter the state.'
    if (!/^[1-9]\d{5}$/.test(values.pickup_pincode)) problems.pickup_pincode = 'Enter a valid 6-digit PIN code.'
  }
  if (step === 3 || step === 4) {
    if (!(Number(values.dispatch_sla_hours) >= 1)) problems.dispatch_sla_hours = 'Enter the dispatch time in hours.'
    if (!(Number(values.settlement_cycle_days) >= 1)) problems.settlement_cycle_days = 'Enter the settlement cycle in days.'
    if (!(Number(values.return_window_days) >= 1)) problems.return_window_days = 'Enter the return window in days.'
  }
  return problems
}

function VendorForm({ vendor, onClose, onSaved }) {
  const form = useForm(vendor ? { ...FIELDS, ...Object.fromEntries(Object.keys(FIELDS).map((key) => [key, vendor[key] ?? FIELDS[key]])), password: '' } : FIELDS)
  const [step, setStep] = useState(0)
  const [logo, setLogo] = useState(vendor?.logo_url)
  const { toast } = useFeedback()

  function check(next) {
    const problems = problemsFor(step, form.values, vendor)
    form.setErrors(problems)
    if (Object.keys(problems).length) return
    setStep(next)
  }

  const save = form.submit(async (values) => {
    const body = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === '' ? null : value]))
    if (vendor) {
      await api.put(`/admin/vendors/${vendor.id}`, body)
      toast('Vendor saved')
      onSaved()
      return
    }
    const created = await api.post('/admin/vendors', body)
    toast('Vendor created. Upload the logo, then share the sign-in details.')
    onSaved(created.data.data.id)
  }, (values) => problemsFor(4, values, vendor))

  return (
    <SidePanel
      open
      onClose={onClose}
      title={vendor ? vendor.business_name : 'Onboard vendor'}
      subtitle={vendor ? `Code ${vendor.code}` : `Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`}
      width={620}
      locked={form.saving}
      onSubmit={step === 4 ? save : (event) => { event.preventDefault(); check(Math.min(step + 1, 4)) }}
      footer={<>
        <Button variant="secondary" onClick={step === 0 ? onClose : () => setStep(step - 1)}>{step === 0 ? 'Cancel' : 'Back'}</Button>
        {step < 4
          ? <Button type="submit">Continue</Button>
          : <Button type="submit" loading={form.saving}>{vendor ? 'Save changes' : 'Create vendor'}</Button>}
      </>}
    >
      <ol className="mb-5 grid grid-cols-5 gap-1">
        {STEPS.map((label, index) => (
          <li key={label} className={`rounded-md px-1 py-1.5 text-center text-[11.5px] font-semibold ${index === step ? 'bg-teal text-white' : index < step ? 'bg-teal-soft text-teal-dark' : 'bg-canvas text-muted'}`}>{label}</li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid grid-cols-2 items-start gap-4">
          <Input label="Business name" required className="col-span-2" hint="The name shown in the vendor portal" {...form.bind('business_name')} />
          <Input label="Legal name" hint="As registered, if different" {...form.bind('legal_name')} />
          <Input label="GSTIN" maxLength={15} hint="Optional" {...form.bind('gstin')} onChange={(event) => form.set('gstin', event.target.value.toUpperCase())} />
          {vendor && <div className="w-32"><ImageUpload api={api} endpoint={`/admin/vendors/${vendor.id}/logo`} label="Logo" ratio="1 / 1" value={logo} onChange={(asset) => { setLogo(asset.logo_url); toast('Logo uploaded') }} /></div>}
        </div>
      )}

      {step === 1 && (
        <div className="grid grid-cols-2 items-start gap-4">
          <Input label="Contact name" required {...form.bind('contact_name')} />
          <Input label="Mobile" required inputMode="numeric" maxLength={10} {...form.bind('mobile')} />
          <Input label="Email" required type="email" hint="Used to sign in to the vendor portal" {...form.bind('email')} />
          <Input label={vendor ? 'New password' : 'Password'} required={!vendor} type="password" autoComplete="new-password" hint={vendor ? 'Leave empty to keep the current one' : 'At least 8 characters. Share it privately.'} {...form.bind('password')} />
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-2 items-start gap-4">
          <Input label="Address" required className="col-span-2" {...form.bind('pickup_line1')} />
          <Input label="Address line 2" className="col-span-2" {...form.bind('pickup_line2')} />
          <Input label="City" required {...form.bind('pickup_city')} />
          <Input label="State" required {...form.bind('pickup_state')} />
          <Input label="PIN code" required inputMode="numeric" maxLength={6} {...form.bind('pickup_pincode')} />
        </div>
      )}

      {step === 3 && (
        <div className="grid grid-cols-2 items-start gap-4">
          <Input label="Dispatch within (hours)" required type="number" min="1" {...form.bind('dispatch_sla_hours')} />
          <Input label="Settle every (days)" required type="number" min="1" {...form.bind('settlement_cycle_days')} />
          <Input label="Return window (days)" required type="number" min="1" hint="Shown on the vendor terms" {...form.bind('return_window_days')} />
          <Textarea label="Packaging rules" className="col-span-2" hint="The vendor sees these on their profile and terms" {...form.bind('packaging_rules')} />
          <Textarea label="Private notes" className="col-span-2" hint="Only admins see these" {...form.bind('notes')} />
        </div>
      )}

      {step === 4 && (
        <div className="grid gap-3 text-[13.5px]">
          <p><b>Business.</b> {form.values.business_name}{form.values.legal_name ? ` · ${form.values.legal_name}` : ''}{form.values.gstin ? ` · ${form.values.gstin}` : ''}</p>
          <p><b>Contact.</b> {form.values.contact_name} · {form.values.mobile} · {form.values.email}</p>
          <p><b>Pickup.</b> {[form.values.pickup_line1, form.values.pickup_line2, form.values.pickup_city, form.values.pickup_state, form.values.pickup_pincode].filter(Boolean).join(', ')}</p>
          <p><b>Terms.</b> Dispatch within {form.values.dispatch_sla_hours} hours. Settlement every {form.values.settlement_cycle_days} days. Return window {form.values.return_window_days} days.</p>
          {form.values.packaging_rules && <p><b>Packaging.</b> {form.values.packaging_rules}</p>}
          <p className="text-muted">{vendor ? (vendor.agreement_accepted ? `Vendor terms accepted on ${vendor.agreement_accepted_at}.` : 'The vendor has not accepted the current vendor terms yet.') : 'The vendor signs in with the email and password, then accepts the vendor terms before orders, stock or settlements open.'}</p>
          {!vendor && <p className="text-muted">After creation, upload the vendor logo on the next screen.</p>}
        </div>
      )}
    </SidePanel>
  )
}

function EditVendor({ id, onClose, onSaved }) {
  const state = useFetch(api, `/admin/vendors/${id}`)
  if (state.data) return <VendorForm vendor={state.data} onClose={onClose} onSaved={onSaved} />
  return <SidePanel open onClose={onClose} title="Vendor" width={620}><Loaded state={state} /></SidePanel>
}

export default function Vendors() {
  const navigate = useNavigate()
  const list = useList(api, '/admin/vendors')
  const [editing, setEditing] = useState(null)
  const { run } = useAction()
  const { confirm } = useFeedback()
  const saved = (id) => { list.reload(); setEditing(id || null) }

  async function setStatus(row, status) {
    if (status === 'suspended' && !(await confirm({ title: `Suspend ${row.business_name}?`, body: `They are signed out at once and get no new orders.${row.open_orders ? ` They still have ${row.open_orders} open order(s). Move those to another vendor from each order page.` : ''}`, action: 'Suspend vendor', danger: true }))) return
    if (await run('status', () => api.put(`/admin/vendors/${row.id}/status`, { status }))) list.reload()
  }

  return (
    <>
      <PageHeader title="Vendors" subtitle="Onboard partners, record their working terms, and manage portal access"><Button icon={Plus} onClick={() => setEditing('new')}>Onboard vendor</Button></PageHeader>
      <div className="panel">
        <FilterBar list={list} placeholder="Business, contact, code or mobile" filters={[{ key: 'status', label: 'Status', items: options(['active', 'suspended']) }]} />
        <DataTable
          list={list}
          onRowClick={(row) => setEditing(row.id)}
          empty={{ icon: Store, title: 'No vendors yet', children: <Button icon={Plus} onClick={() => setEditing('new')}>Onboard vendor</Button> }}
          columns={[
            { key: 'business_name', label: 'Vendor', sort: 'business_name', render: (row) => <span className="flex items-center gap-3"><Thumb src={row.logo_url} /><span><b className="block text-teal-dark">{row.business_name}</b><span className="text-[12.5px] text-muted">{row.code}</span></span></span> },
            { key: 'contact_name', label: 'Contact', render: (row) => <>{row.contact_name}<span className="tabular block text-[12.5px] text-muted">{row.mobile}</span></> },
            { key: 'supplier_products_count', label: 'Products', sort: 'supplier_products_count', align: 'right' },
            { key: 'open_orders', label: 'Open orders', align: 'right', render: (row) => number(row.open_orders) },
            { key: 'dispatch_sla_hours', label: 'Dispatch time', align: 'right', wide: true, render: (row) => `${row.dispatch_sla_hours} h` },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> },
          ]}
          actions={(row) => <ActionMenu label={`Actions for ${row.business_name}`} items={[
            { icon: Pencil, label: 'Edit', onClick: () => setEditing(row.id) },
            { icon: Boxes, label: 'View stock', onClick: () => navigate(`/vendor-products?vendor_id=${row.id}`) },
            { icon: ShoppingBag, label: 'View orders', onClick: () => navigate(`/orders?vendor_id=${row.id}`) },
            row.status === 'active'
              ? { icon: Ban, label: 'Suspend', danger: true, onClick: () => setStatus(row, 'suspended') }
              : { icon: CheckCircle2, label: 'Activate', onClick: () => setStatus(row, 'active') },
          ]} />}
        />
      </div>
      {editing === 'new' && <VendorForm onClose={() => setEditing(null)} onSaved={saved} />}
      {editing && editing !== 'new' && <EditVendor id={editing} onClose={() => setEditing(null)} onSaved={saved} />}
    </>
  )
}
