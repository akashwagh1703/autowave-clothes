import { Clock, Mail, Phone } from 'lucide-react'
import { Details, Loaded, PageHeader, Panel, Status, Thumb } from '@ui/ui.jsx'
import { useFetch } from '@ui/hooks.js'
import api from '../api.js'

export default function Profile() {
  const state = useFetch(api, '/vendor/profile')
  const store = useFetch(api, '/storefront/settings')
  const contact = store.data?.contact || {}
  const lines = [
    contact.support_phone?.value && { icon: Phone, text: contact.support_phone.value, href: `tel:${contact.support_phone.value}` },
    contact.support_email?.value && { icon: Mail, text: contact.support_email.value, href: `mailto:${contact.support_email.value}` },
    contact.support_hours?.value && { icon: Clock, text: contact.support_hours.value },
  ].filter(Boolean)

  return (
    <>
      <PageHeader title="Profile and support" subtitle="To change these details, contact AutoWave Clothes" />
      <Loaded state={state}>{(data) => (
        <div className="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
          <div className="grid gap-4">
            <Panel title="Business">
              <div className="mb-5 flex items-center gap-4"><Thumb src={data.logo_url} size={64} /><div><b className="block text-[17px]">{data.business_name}</b><span className="mr-2 text-muted">{data.code}</span><Status value={data.status} /></div></div>
              <Details items={[['Legal name', data.legal_name], ['GSTIN', data.gstin], ['Contact', data.contact_name], ['Mobile', data.mobile], ['Email', data.email]]} />
            </Panel>
            <Panel title="Pickup address">
              {data.pickup ? <Details items={[['Address', [data.pickup.line1, data.pickup.line2].filter(Boolean).join(', ')], ['City', data.pickup.city], ['State', data.pickup.state], ['PIN code', data.pickup.pincode]]} /> : <p className="text-muted">AutoWave has not recorded a pickup address yet.</p>}
            </Panel>
            <Panel title="Working terms" action={<a href="/agreement" className="text-[13px] font-semibold text-teal-dark">View vendor terms</a>}>
              <Details items={[['Dispatch within', `${data.dispatch_sla_hours} hours`], ['Settlement every', data.settlement_cycle_days && `${data.settlement_cycle_days} days`], ['Return window', data.return_window_days && `${data.return_window_days} days`], ['Terms', data.agreement_accepted ? `Accepted ${data.agreement_accepted_at}` : 'Not accepted yet']]} />
              {data.packaging_rules && <div className="mt-4 border-t border-line pt-4"><p className="text-[12.5px] text-muted">Packaging rules</p><p className="whitespace-pre-line">{data.packaging_rules}</p></div>}
            </Panel>
          </div>
          <Panel title="Contact AutoWave Clothes">
            {lines.length === 0 ? <p className="text-muted">Use your usual AutoWave Clothes contact.</p> : (
              <ul className="grid gap-3">{lines.map(({ icon: Icon, text, href }) => <li key={text} className="flex items-center gap-3"><Icon size={17} className="flex-none text-teal" />{href ? <a href={href} className="font-semibold break-all text-teal-dark underline">{text}</a> : text}</li>)}</ul>
            )}
            <p className="mt-4 border-t border-line pt-3 text-[13px] text-muted">Mention the order number so we can help faster.</p>
          </Panel>
        </div>
      )}</Loaded>
    </>
  )
}
