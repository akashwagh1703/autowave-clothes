import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Loaded, PageHeader } from '@ui/ui.jsx'
import { useFetch } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

export default function Agreement({ required = false, onAccepted }) {
  const state = useFetch(api, '/vendor/agreement')
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const { toast } = useFeedback()
  const navigate = useNavigate()

  async function accept() {
    if (!checked) return toast('Confirm that you accept the vendor terms.', 'error')
    setBusy(true)
    try {
      await api.post('/vendor/agreement/accept', { accepted: true, version: state.data.version })
      toast('Vendor terms accepted')
      onAccepted?.()
      navigate('/', { replace: true })
    } catch (error) {
      toast(error.response?.data?.message || 'Unable to save the acceptance.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Vendor terms" subtitle={required ? 'Read and accept these terms before orders, stock and settlements open.' : 'The working terms between your business and AutoWave Clothes.'} />
      <Loaded state={state}>{(data) => (
        <article className="panel mx-auto max-w-3xl p-5 sm:p-6">
          <p className="text-[12.5px] font-semibold uppercase tracking-wide text-muted">Version {data.version} · {data.effective}</p>
          <h2 className="mt-1 text-xl font-semibold">{data.title}</h2>
          <div className="mt-5 grid gap-5">
            {data.sections.map((section) => (
              <section key={section.heading}>
                <h3 className="font-semibold">{section.heading}</h3>
                {section.body.map((line) => <p key={line} className="mt-1.5 text-[14px] leading-6 text-muted">{line}</p>)}
              </section>
            ))}
          </div>
          {data.accepted ? (
            <p className="mt-6 rounded-lg bg-teal-soft px-3 py-2 text-[13.5px] font-medium text-teal-dark">Accepted on {data.accepted_at}.</p>
          ) : (
            <div className="mt-6 border-t border-line pt-4">
              <label className="flex items-start gap-3 text-[14px]">
                <input type="checkbox" className="mt-1" checked={checked} onChange={(event) => setChecked(event.target.checked)} />
                <span>I have read these vendor terms and I accept them for this business.</span>
              </label>
              <Button className="mt-4" loading={busy} onClick={accept}>Accept vendor terms</Button>
            </div>
          )}
        </article>
      )}</Loaded>
    </>
  )
}
