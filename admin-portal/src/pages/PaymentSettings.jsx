import { Save } from 'lucide-react'
import { Button, Loaded, PageHeader } from '@ui/ui.jsx'
import { Input, Select, Toggle } from '@ui/form.jsx'
import { useFetch, useForm, useUnsavedWarning } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const MODES = [
  { value: 'sandbox', label: 'Sandbox / test' },
  { value: 'live', label: 'Live' },
]

function secretBind(form, path) {
  const [group, field] = path.split('.')
  return {
    value: form.values[group][field] || '',
    error: form.errors[path],
    onChange: (event) => form.set(group, { ...form.values[group], [field]: event.target.value }),
  }
}

function GatewayCard({ title, hint, form, name, fields }) {
  const gateway = form.values[name]
  const set = (patch) => form.set(name, { ...gateway, ...patch })
  return (
    <section className="rounded-lg border border-line p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[16px]">{title}</h2>
          <p className="text-[13px] text-muted">{hint}</p>
        </div>
        <Toggle label={gateway.enabled ? 'On' : 'Off'} checked={gateway.enabled} onChange={(enabled) => set({ enabled })} compact />
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Select label="Mode" items={MODES} value={gateway.mode} onChange={(event) => set({ mode: event.target.value })} />
        {fields.map((field) => (
          <Input
            key={field.key}
            label={field.label}
            type={field.secret ? 'password' : 'text'}
            autoComplete="off"
            hint={gateway[`${field.key}_set`] ? 'Leave the masked value as it is to keep the saved key.' : field.hint}
            className={field.wide ? 'sm:col-span-2' : ''}
            {...secretBind(form, `${name}.${field.key}`)}
          />
        ))}
      </div>
      {form.values.webhooks?.[name] && (
        <p className="mt-4 break-all rounded-lg bg-well px-3 py-2 text-[12.5px] text-muted">
          Webhook URL: {form.values.webhooks[name]}
        </p>
      )}
    </section>
  )
}

function SettingsForm({ initial }) {
  const form = useForm(initial)
  const { toast } = useFeedback()
  useUnsavedWarning(form.dirty)

  const save = form.submit(async (values) => {
    const response = await api.put('/admin/payments', {
      razorpay: values.razorpay,
      phonepe: values.phonepe,
      cod: values.cod,
    })
    form.reset(response.data.data)
    toast('Payment settings saved.')
  })

  return (
    <form onSubmit={save} noValidate>
      <PageHeader title="Payments" subtitle="Switch methods on or off, then paste sandbox or live keys. Secrets stay hidden after save.">
        <Button type="submit" icon={Save} loading={form.saving} disabled={!form.dirty}>{form.dirty ? 'Save changes' : 'Saved'}</Button>
      </PageHeader>
      <div className="grid gap-4">
        {form.values.sandbox_fallback && (
          <p className="rounded-lg bg-info-soft px-4 py-3 text-info">No live or sandbox gateway is switched on, so local checkout still uses the test payment. Switch Razorpay or PhonePe on to replace it.</p>
        )}
        <GatewayCard
          title="Razorpay"
          hint="Hosted checkout for UPI, cards, netbanking and wallets."
          form={form}
          name="razorpay"
          fields={[
            { key: 'key_id', label: 'Key ID', hint: 'Starts with rzp_test_ in sandbox or rzp_live_ in live.' },
            { key: 'key_secret', label: 'Key secret', secret: true },
            { key: 'webhook_secret', label: 'Webhook secret', secret: true, wide: true, hint: 'Required before Razorpay can be switched on. Used to verify payment events.' },
          ]}
        />
        <GatewayCard
          title="PhonePe"
          hint="PhonePe checkout. Sandbox can use the public UAT merchant and salt, or your dashboard Client ID keys."
          form={form}
          name="phonepe"
          fields={[
            { key: 'merchant_id', label: 'Merchant ID' },
            { key: 'salt_key', label: 'Sandbox salt key', secret: true, hint: 'Used for PhonePe UAT sandbox testing.' },
            { key: 'salt_index', label: 'Sandbox salt index', hint: 'Usually 1 for the public UAT merchant.' },
            { key: 'client_id', label: 'Client ID', hint: 'Required for live checkout, or when sandbox salt is not used.' },
            { key: 'client_secret', label: 'Client secret', secret: true },
            { key: 'client_version', label: 'Client version' },
            { key: 'webhook_username', label: 'Webhook username', hint: 'Required with the password, unless you use the HMAC secret, before PhonePe can be switched on.' },
            { key: 'webhook_password', label: 'Webhook password', secret: true },
            { key: 'webhook_secret', label: 'Webhook HMAC secret', secret: true, wide: true, hint: 'Required if the PhonePe webhook uses HMAC instead of username and password.' },
          ]}
        />
        <section className="rounded-lg border border-line p-4 sm:p-5">
          <Toggle
            label="Cash on delivery"
            hint="Customers can place the order and pay when it is delivered."
            checked={form.values.cod.enabled}
            onChange={(enabled) => form.set('cod', { ...form.values.cod, enabled })}
          />
          <div className="mt-4 max-w-sm">
            <Input
              label="Maximum COD order amount"
              prefix="₹"
              type="number"
              min="0"
              step="0.01"
              hint="Leave empty for no limit."
              value={form.values.cod.max_amount || ''}
              onChange={(event) => form.set('cod', { ...form.values.cod, max_amount: event.target.value })}
            />
          </div>
        </section>
      </div>
    </form>
  )
}

export default function PaymentSettings() {
  const state = useFetch(api, '/admin/payments')
  return <Loaded state={state}>{(data) => <SettingsForm initial={data} />}</Loaded>
}
