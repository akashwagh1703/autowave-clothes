import { Save } from 'lucide-react'
import { Button, Loaded, PageHeader } from '@ui/ui.jsx'
import { Input, Textarea, Toggle } from '@ui/form.jsx'
import { useFetch, useForm, useUnsavedWarning } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

function SettingsForm({ initial }) {
  const form = useForm(initial)
  const { toast } = useFeedback()
  useUnsavedWarning(form.dirty)

  const save = form.submit(async (values) => {
    const response = await api.put('/admin/login-settings', {
      enabled: values.enabled,
      google_enabled: values.google_enabled,
      phone_enabled: values.phone_enabled,
      email_enabled: values.email_enabled,
      require_email_verification: values.require_email_verification,
      password_reset_enabled: values.password_reset_enabled,
      api_key: values.api_key,
      auth_domain: values.auth_domain,
      project_id: values.project_id,
      app_id: values.app_id,
      service_account: values.service_account,
    })
    form.reset(response.data.data)
    toast('Login settings saved.')
  })

  return (
    <form onSubmit={save} noValidate>
      <PageHeader title="Login settings" subtitle="Customer login uses Firebase Authentication. Secrets stay hidden after save.">
        <Button type="submit" icon={Save} loading={form.saving} disabled={!form.dirty}>{form.dirty ? 'Save changes' : 'Saved'}</Button>
      </PageHeader>
      <div className="grid gap-4">
        <section className="rounded-lg border border-line p-4 sm:p-5">
          <Toggle
            label="Firebase customer login"
            hint="Turn this on after the Firebase keys are saved. Admin and vendor login stay on email and password."
            checked={form.values.enabled}
            onChange={(enabled) => form.set('enabled', enabled)}
          />
          {!form.values.ready && (
            <p className="mt-3 rounded-lg bg-info-soft px-4 py-3 text-info">Customer login stays closed until Firebase is switched on with the API key, auth domain, project ID and app ID.</p>
          )}
          <p className="mt-3 text-[13px] text-muted">In Firebase, enable Google, Email/Password and Phone. Allow India in the SMS region policy. Add localhost, 127.0.0.1 and the live store domain to Authorized domains. Phone OTP SMS needs billing enabled. Real SMS from this computer needs http://127.0.0.1:3000, because Firebase blocks phone login on localhost.</p>
        </section>
        <section className="rounded-lg border border-line p-4 sm:p-5">
          <h2 className="mb-4 text-[16px]">Firebase web app</h2>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Input label="API key" type="password" autoComplete="off" hint={form.values.api_key_set ? 'Leave the masked value as it is to keep the saved key.' : 'From Firebase project settings, Web app.'} value={form.values.api_key || ''} error={form.errors.api_key} onChange={(event) => form.set('api_key', event.target.value)} />
            <Input label="Auth domain" hint="Usually project-id.firebaseapp.com" value={form.values.auth_domain || ''} error={form.errors.auth_domain} onChange={(event) => form.set('auth_domain', event.target.value)} />
            <Input label="Project ID" value={form.values.project_id || ''} error={form.errors.project_id} onChange={(event) => form.set('project_id', event.target.value)} />
            <Input label="App ID" value={form.values.app_id || ''} error={form.errors.app_id} onChange={(event) => form.set('app_id', event.target.value)} />
            <Textarea className="sm:col-span-2" label="Service-account JSON" hint={form.values.service_account_set ? 'A service account is already saved. Paste a new JSON file only to replace it.' : 'Optional. Paste the full JSON from Firebase project settings → Service accounts.'} value={form.values.service_account || ''} error={form.errors.service_account} onChange={(event) => form.set('service_account', event.target.value)} rows={6} />
          </div>
        </section>
        <section className="rounded-lg border border-line p-4 sm:p-5">
          <h2 className="mb-2 text-[16px]">Customer login methods</h2>
          <p className="mb-3 text-[13px] text-muted">Keep mobile OTP on so existing customers can still open their orders.</p>
          <Toggle label="Google login" checked={form.values.google_enabled} onChange={(google_enabled) => form.set('google_enabled', google_enabled)} />
          <Toggle label="Mobile OTP" hint="Firebase sends the SMS. Checkout still needs a verified Indian mobile number." checked={form.values.phone_enabled} onChange={(phone_enabled) => form.set('phone_enabled', phone_enabled)} />
          <Toggle label="Email and password" hint="Customers can register and login with email." checked={form.values.email_enabled} onChange={(email_enabled) => form.set('email_enabled', email_enabled)} />
          <Toggle label="Require email verification" hint="Email accounts must verify the address before login." checked={form.values.require_email_verification} onChange={(require_email_verification) => form.set('require_email_verification', require_email_verification)} />
          <Toggle label="Password reset" hint="Customers can request a Firebase password-reset email." checked={form.values.password_reset_enabled} onChange={(password_reset_enabled) => form.set('password_reset_enabled', password_reset_enabled)} />
        </section>
      </div>
    </form>
  )
}

export default function LoginSettings() {
  const state = useFetch(api, '/admin/login-settings')
  return <Loaded state={state}>{(data) => <SettingsForm initial={data} />}</Loaded>
}
