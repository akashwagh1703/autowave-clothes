import { useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, ImagePlus, Save } from 'lucide-react'
import { Button, EmptyState, HoldButton, IconButton, Loaded, PageHeader, Tabs } from '@ui/ui.jsx'
import { ImageUpload, Input } from '@ui/form.jsx'
import { money } from '@ui/lib.js'
import { useFetch, useForm, useUnsavedWarning } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const TABS = [
  { value: 'contact', label: 'Store and contact', fields: ['announcement', 'support_email', 'support_phone', 'support_hours', 'offer_codes'] },
  { value: 'shipping', label: 'Shipping', fields: ['flat_rate', 'free_above'] },
  { value: 'homepage', label: 'Homepage slides', fields: ['hero_slides'] },
]

function Slides({ form }) {
  const slides = form.values.hero_slides
  const update = (change) => form.set('hero_slides', change)
  const edit = (index, patch) => update((current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)))
  const move = (index, by) => update((current) => {
    const next = [...current]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    return next
  })
  const add = () => update((current) => [...current, { title: '', subtitle: '', cta: '', href: '', align: 'left', desktop_image: '', mobile_image: '' }])
  const field = (index, name) => ({ value: slides[index][name] || '', error: form.errors[`hero_slides.${index}.${name}`], onChange: (event) => edit(index, { [name]: event.target.value }) })
  const addButton = <Button variant="secondary" icon={ImagePlus} disabled={slides.length >= 8} onClick={add}>Add slide</Button>

  if (slides.length === 0) return <EmptyState icon={ImagePlus} title="No slides" body="The homepage shows its standard welcome message until you add one.">{addButton}</EmptyState>
  return (
    <div className="grid gap-4">
      {slides.map((slide, index) => (
        <section key={index} className="rounded-lg border border-line">
          <header className="flex items-center justify-between border-b border-line bg-well px-4 py-1.5">
            <h3 className="text-[14px]">Slide {index + 1}</h3>
            <div className="flex">
              <IconButton icon={ArrowUp} label="Move up" disabled={index === 0} onClick={() => move(index, -1)} />
              <IconButton icon={ArrowDown} label="Move down" disabled={index === slides.length - 1} onClick={() => move(index, 1)} />
              <HoldButton size="sm" variant="danger-soft" onHold={() => update((current) => current.filter((_, position) => position !== index))}>Hold to remove</HoldButton>
            </div>
          </header>
          <div className="grid items-start gap-5 p-4 lg:grid-cols-[1.2fr_1fr]">
            <div className="grid grid-cols-2 items-start gap-4">
              <Input label="Title" maxLength={120} className="col-span-2" hint="Leave empty to hide this text on the homepage." {...field(index, 'title')} />
              <Input label="Text" maxLength={240} className="col-span-2" {...field(index, 'subtitle')} />
              <Input label="Button text" maxLength={40} {...field(index, 'cta')} />
              <Input label="Button link" placeholder="/women" {...field(index, 'href')} />
            </div>
            <div className="grid grid-cols-[1.8fr_1fr] gap-4">
              <ImageUpload api={api} label="Desktop image" collection="banners" ratio="16 / 9" hint="Optional. A slide with only an image shows the photo alone." value={slide.desktop_image} error={form.errors[`hero_slides.${index}.desktop_image`]} onChange={(asset) => edit(index, { desktop_image: asset.url })} onRemove={() => edit(index, { desktop_image: '' })} />
              <ImageUpload api={api} label="Phone image" collection="banners" ratio="4 / 5" hint="Optional" value={slide.mobile_image} onChange={(asset) => edit(index, { mobile_image: asset.url })} onRemove={() => edit(index, { mobile_image: '' })} />
            </div>
          </div>
        </section>
      ))}
      <div>{addButton}</div>
    </div>
  )
}

function SettingsForm({ initial }) {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((item) => item.value === params.get('tab')) || TABS[0]
  const form = useForm(initial)
  const { toast } = useFeedback()
  useUnsavedWarning(form.dirty)

  const save = form.submit(async (values) => {
    const response = await api.put('/admin/settings', values)
    form.reset(response.data.data)
    toast('Settings saved. The store shows them within a minute.')
  }, (values) => {
    const problems = {
      support_email: !values.support_email || /^\S+@\S+\.\S+$/.test(values.support_email) ? '' : 'Enter a valid email.',
      flat_rate: values.flat_rate !== '' && Number(values.flat_rate) >= 0 ? '' : 'Enter the shipping charge.',
      free_above: values.free_above !== '' && Number(values.free_above) >= 0 ? '' : 'Enter an amount.',
      ...Object.fromEntries(values.hero_slides.flatMap((slide, index) => [
        [`hero_slides.${index}.href`, !slide.href?.trim() || slide.href.trim().startsWith('/') || slide.href.trim().startsWith('https://') ? '' : 'Start the link with / for a page on this site, or https:// for another site.'],
      ])),
    }
    const failed = Object.keys(problems).find((key) => problems[key])
    const target = failed && TABS.find((item) => item.fields.some((name) => failed.startsWith(name)))
    if (target && target.value !== tab.value) setParams({ tab: target.value })
    return problems
  })
  const { values } = form

  return (
    <form onSubmit={save} noValidate>
      <PageHeader title="Store settings" subtitle="Saved changes reach the store within a minute">
        <Button type="submit" icon={Save} loading={form.saving} disabled={!form.dirty}>{form.dirty ? 'Save changes' : 'Saved'}</Button>
      </PageHeader>
      <div className="panel">
        <Tabs label="Settings" value={tab.value} onChange={(value) => setParams({ tab: value })} items={TABS} />
        <div className="p-4 sm:p-5">
          {tab.value === 'contact' && (
            <div className="grid max-w-3xl items-start gap-4 sm:grid-cols-2">
              <Input label="Announcement" className="sm:col-span-2" maxLength={140} hint="Shown at the very top of every store page. If it mentions shipping prices, update it when they change." {...form.bind('announcement')} />
              <Input label="Support email" type="email" {...form.bind('support_email')} />
              <Input label="Support phone" type="tel" {...form.bind('support_phone')} />
              <Input label="Support hours" className="sm:col-span-2" maxLength={120} placeholder="For example: Monday to Saturday, 10 am to 6 pm" hint="Shown in the footer and on the contact page when filled in" {...form.bind('support_hours')} />
              <Input label="Coupons on the Offers page" className="sm:col-span-2" maxLength={300} placeholder="WAVE10, WELCOME5" hint="Separate codes with commas. Only active coupons are shown. Leave empty to show none." {...form.bind('offer_codes')} />
            </div>
          )}
          {tab.value === 'shipping' && (
            <div className="grid max-w-3xl items-start gap-4 sm:grid-cols-2">
              <Input label="Shipping charge" required prefix="₹" type="number" min="0" step="0.01" {...form.bind('flat_rate')} />
              <Input label="Free shipping from" required prefix="₹" type="number" min="0" step="0.01" hint="Order value after discounts" {...form.bind('free_above')} />
              <p className="rounded-lg bg-info-soft px-4 py-3 text-info sm:col-span-2">Customers pay <b>{money(values.flat_rate)}</b> for shipping, or nothing when their order reaches <b>{money(values.free_above)}</b>.</p>
            </div>
          )}
          {tab.value === 'homepage' && <Slides form={form} />}
        </div>
      </div>
    </form>
  )
}

export default function StoreSettings() {
  const state = useFetch(api, '/admin/settings')
  return <Loaded state={state}>{(data) => <SettingsForm initial={data} />}</Loaded>
}
