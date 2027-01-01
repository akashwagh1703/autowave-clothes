import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ImagePlus, Plus, Save, Send, Star, Trash2 } from 'lucide-react'
import { Badge, Button, IconButton, Loaded, Notice, PageHeader, Panel, Status } from '@ui/ui.jsx'
import { Field, Input, Select, Textarea, Toggle } from '@ui/form.jsx'
import { errorMessage, money, options } from '@ui/lib.js'
import { useAction, useFetch, useForm, useUnsavedWarning } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const BLANK = {
  category_id: '', name: '', sku: '', audience: 'women', short_description: '', description: '', fabric: '', print_name: '', wash_care: '',
  shipping_info: '', mrp: '', selling_price: '', return_eligible: true, exchange_eligible: true, supplier_sku: '', supplier_cost: '',
  variants: [{ size: 'M', colour: '', colour_hex: '#ffffff', selling_price: null, mrp: null, quantity: 0 }],
}

function Variants({ form, locked }) {
  const rows = form.values.variants
  const change = (index, patch) => form.set('variants', (current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)))
  const add = () => form.set('variants', (current) => [...current, { size: '', colour: current.at(-1)?.colour || '', colour_hex: current.at(-1)?.colour_hex || '#ffffff', selling_price: null, mrp: null, quantity: 0 }])
  const remove = (index) => form.set('variants', (current) => current.filter((_, position) => position !== index))
  const error = (index, name) => form.errors[`variants.${index}.${name}`]

  return (
    <Panel title="Sizes, colours and stock" action={!locked && <Button variant="secondary" size="sm" icon={Plus} onClick={add}>Add variant</Button>} flush>
      <p className="px-4 pt-3 text-[13px] text-muted">Leave the price empty to use the product price. Stock is the pieces you can ship.</p>
      <ul className="divide-y divide-line">
        {rows.map((row, index) => (
          <li key={row.id || `new-${index}`} className="grid grid-cols-2 items-start gap-3 px-4 py-3 md:grid-cols-[1fr_1.3fr_1fr_1fr_0.8fr_auto]">
            <Input label="Size" disabled={locked} value={row.size} error={error(index, 'size')} onChange={(event) => change(index, { size: event.target.value })} />
            <Field label="Colour" error={error(index, 'colour') || error(index, 'colour_hex')} htmlFor={`colour-${index}`}>
              <div className="flex gap-2">
                <input type="color" aria-label="Colour swatch" disabled={locked} className="h-[38px] w-11 flex-none cursor-pointer rounded-lg border border-line-strong bg-white p-1" value={row.colour_hex || '#ffffff'} onChange={(event) => change(index, { colour_hex: event.target.value })} />
                <input id={`colour-${index}`} className="control" disabled={locked} aria-invalid={error(index, 'colour') ? true : undefined} value={row.colour} onChange={(event) => change(index, { colour: event.target.value })} />
              </div>
            </Field>
            <Input label="Price" disabled={locked} prefix="₹" type="number" min="0" step="0.01" placeholder={String(form.values.selling_price || '')} value={row.selling_price ?? ''} onChange={(event) => change(index, { selling_price: event.target.value === '' ? null : event.target.value })} />
            <Input label="Original price" disabled={locked} prefix="₹" type="number" min="0" step="0.01" placeholder={String(form.values.mrp || '')} value={row.mrp ?? ''} onChange={(event) => change(index, { mrp: event.target.value === '' ? null : event.target.value })} />
            <Input label="Stock" disabled={locked} type="number" min="0" value={row.quantity ?? 0} error={form.errors[`stocks.${index}.quantity`]} onChange={(event) => change(index, { quantity: event.target.value })} />
            {!locked && !row.id && (
              <div className="col-span-2 flex items-center justify-end md:col-span-1 md:mt-[27px]">
                <IconButton icon={Trash2} label="Remove variant" disabled={rows.length === 1} onClick={() => remove(index)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function Photos({ product, locked, onChange }) {
  const input = useRef(null)
  const [progress, setProgress] = useState('')
  const { toast, confirm } = useFeedback()
  const { busy, run } = useAction()

  async function upload(event) {
    const files = [...event.target.files]
    event.target.value = ''
    for (const [index, file] of files.entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}`)
      const body = new FormData()
      body.append('file', file)
      try {
        const response = await api.post(`/vendor/submissions/${product.id}/media`, body)
        onChange(response.data.data)
      } catch (error) {
        toast(`${file.name}: ${errorMessage(error)}`, 'error')
      }
    }
    setProgress('')
  }
  async function act(name, request) {
    const response = await run(name, request)
    if (response) onChange(response.data.data)
  }

  return (
    <Panel title="Photos and video" action={!locked && <Button variant="secondary" size="sm" icon={ImagePlus} loading={Boolean(progress)} onClick={() => input.current.click()}>{progress || 'Upload'}</Button>}>
      {!locked && <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4" className="sr-only" aria-label="Product photos" onChange={upload} />}
      {product.media.length === 0 ? <p className="text-muted">{locked ? 'No photos on this product.' : 'No photos yet. The first photo becomes the main one. Create the product first, then add photos.'}</p> : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {product.media.map((item) => (
            <li key={item.id} className="relative overflow-hidden rounded-lg border border-line bg-well" style={{ aspectRatio: '4 / 5' }}>
              {item.kind === 'video' ? <video src={item.url} muted className="h-full w-full object-cover" /> : <img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />}
              {item.is_primary && <span className="absolute top-1.5 left-1.5"><Badge tone="teal">Main</Badge></span>}
              {!locked && (
                <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-white/90 py-1">
                  {!item.is_primary && item.kind === 'image' && <IconButton icon={Star} size={15} className="h-7 w-7" label="Use as main photo" disabled={Boolean(busy)} onClick={() => act('primary', () => api.put(`/vendor/submissions/${product.id}/media/${item.id}/primary`))} />}
                  <IconButton icon={Trash2} size={15} className="h-7 w-7" label="Remove" disabled={Boolean(busy)} onClick={async () => { if (await confirm({ title: 'Remove this photo?', body: 'It is removed from this product.', action: 'Remove', danger: true })) act('delete', () => api.delete(`/vendor/submissions/${product.id}/media/${item.id}`)) }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Editor({ product, lookups }) {
  const navigate = useNavigate()
  const { toast } = useFeedback()
  const { busy, run } = useAction()
  const [media, setMedia] = useState(product?.media || [])
  const [current, setCurrent] = useState(product)
  const form = useForm(product ? { ...product, variants: product.variants.map((row) => ({ ...row, quantity: row.quantity ?? 0 })) } : BLANK)
  const { values, errors } = form
  const range = lookups.price_range
  const locked = Boolean(current) && !current.can_edit
  useUnsavedWarning(form.dirty && !locked)

  const categories = lookups.categories.filter((row) => row.audience === values.audience)
  useEffect(() => {
    if (!locked && values.category_id && !categories.some((row) => String(row.id) === String(values.category_id))) form.set('category_id', '')
  })

  const payload = (data) => ({
    category_id: data.category_id, name: data.name, sku: data.sku, audience: data.audience,
    short_description: data.short_description, description: data.description, fabric: data.fabric, print_name: data.print_name,
    wash_care: data.wash_care, shipping_info: data.shipping_info, mrp: data.mrp, selling_price: data.selling_price,
    return_eligible: data.return_eligible, exchange_eligible: data.exchange_eligible,
    supplier_sku: data.supplier_sku, supplier_cost: data.supplier_cost,
    variants: data.variants.map(({ id, size, colour, colour_hex, selling_price, mrp }) => ({ id, size, colour, colour_hex, selling_price, mrp })),
    stocks: data.variants.map((row) => ({ size: row.size, colour: row.colour, quantity: row.quantity === '' ? 0 : Number(row.quantity) })),
  })

  const save = form.submit(async (data) => {
    const body = payload(data)
    const response = current ? await api.put(`/vendor/submissions/${current.id}`, body) : await api.post('/vendor/submissions', body)
    const saved = response.data.data
    toast(current ? 'Product saved' : 'Product sent for approval. Add its photos next.')
    if (!current) return navigate(`/submissions/${saved.id}`, { replace: true })
    setCurrent(saved)
    form.reset({ ...saved, variants: saved.variants.map((row) => ({ ...row, quantity: row.quantity ?? 0 })) })
  }, (data) => {
    const price = Number(data.selling_price)
    return {
      name: data.name.trim().length >= 3 ? '' : 'Enter a product name.',
      category_id: data.category_id ? '' : 'Choose a category.',
      sku: data.sku.trim() ? '' : 'Enter a SKU.',
      supplier_sku: data.supplier_sku.trim() ? '' : 'Enter your SKU.',
      supplier_cost: Number(data.supplier_cost) > 0 ? '' : 'Enter your cost.',
      selling_price: price >= Number(range.min) && price <= Number(range.max) ? '' : `Enter a price from ${money(range.min)} to ${money(range.max)}.`,
      mrp: Number(data.mrp) >= price ? '' : 'The original price cannot be lower than the selling price.',
      ...Object.fromEntries(data.variants.flatMap((row, index) => [
        [`variants.${index}.size`, row.size.trim() ? '' : 'Enter a size.'],
        [`variants.${index}.colour`, row.colour.trim() ? '' : 'Enter a colour.'],
      ])),
    }
  })

  async function resubmit() {
    const response = await run('resubmit', () => api.post(`/vendor/submissions/${current.id}/resubmit`))
    if (!response) return
    toast(response.data.message)
    setCurrent(response.data.data)
    form.reset({ ...response.data.data, variants: response.data.data.variants.map((row) => ({ ...row, quantity: row.quantity ?? 0 })) })
  }

  return (
    <form onSubmit={locked ? (event) => event.preventDefault() : save} noValidate>
      <PageHeader back="/submissions" title={current ? current.name : 'Add product'} subtitle={current && <span className="flex items-center gap-2">{current.sku}<Status value={current.status} label={current.status === 'pending' ? 'Waiting for approval' : current.status === 'rejected' ? 'Needs changes' : undefined} /></span>}>
        {current?.status === 'rejected' && <Button icon={Send} loading={busy === 'resubmit'} onClick={resubmit}>Send again</Button>}
        {!locked && <Button type="submit" icon={Save} loading={form.saving} disabled={Boolean(current) && !form.dirty}>{current ? (form.dirty ? 'Save changes' : 'Saved') : 'Send for approval'}</Button>}
      </PageHeader>
      {current?.status === 'pending' && <div className="mb-4"><Notice title="Waiting for AutoWave">You can still edit this product until it is published. Customers cannot see it yet.</Notice></div>}
      {current?.status === 'rejected' && <div className="mb-4"><Notice tone="bad" title="AutoWave asked for changes">{current.review_note || 'Update the product and send it again.'}</Notice></div>}
      {locked && <div className="mb-4"><Notice title="Published by AutoWave">This product is on the store, or no longer waiting for your edits. Change stock from Products and stock.</Notice></div>}
      <div className="grid items-start gap-4 xl:grid-cols-[1.75fr_1fr]">
        <div className="grid gap-4">
          <Panel title="Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Product name" required disabled={locked} maxLength={180} className="sm:col-span-2" {...form.bind('name')} />
              <Select label="Audience" required disabled={locked} items={options(['women', 'girls', 'kids'])} {...form.bind('audience')} />
              <Select label="Category" required disabled={locked} placeholder="Choose a category" items={categories.map((row) => ({ value: row.id, label: row.name }))} {...form.bind('category_id')} />
              <Input label="Store SKU" required disabled={locked} maxLength={60} hint="Letters, numbers, dashes and underscores" {...form.bind('sku')} />
              <Input label="Your SKU" required disabled={locked} maxLength={80} {...form.bind('supplier_sku')} />
              <Input label="Fabric" disabled={locked} {...form.bind('fabric')} />
              <Input label="Print or pattern" disabled={locked} {...form.bind('print_name')} />
              <Input label="Wash care" disabled={locked} {...form.bind('wash_care')} />
              <Input label="Short description" disabled={locked} className="sm:col-span-2" maxLength={500} {...form.bind('short_description')} />
              <Textarea label="Full description" disabled={locked} className="sm:col-span-2" rows={5} {...form.bind('description')} />
              <Input label="Shipping note" disabled={locked} className="sm:col-span-2" {...form.bind('shipping_info')} />
            </div>
          </Panel>
          <Panel title="Price and your cost">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Selling price" required disabled={locked} prefix="₹" type="number" min="0" step="0.01" hint={`From ${money(range.min)} to ${money(range.max)} for one piece. AutoWave can change this before publishing.`} {...form.bind('selling_price')} />
              <Input label="Original price" required disabled={locked} prefix="₹" type="number" min="0" step="0.01" {...form.bind('mrp')} />
              <Input label="Your cost" required disabled={locked} prefix="₹" type="number" min="0" step="0.01" hint="What AutoWave pays you for one piece" {...form.bind('supplier_cost')} />
            </div>
          </Panel>
          <Variants form={form} locked={locked} />
          {errors.variants && <p role="alert" className="font-medium text-danger">{errors.variants}</p>}
        </div>
        <div className="grid gap-4">
          {current ? <Photos product={{ ...current, media }} locked={locked} onChange={setMedia} /> : <Panel title="Photos and video"><p className="text-muted">Send the product first, then add its photos here.</p></Panel>}
          <Panel title="Returns">
            <Toggle label="Can be returned" disabled={locked} {...form.toggle('return_eligible')} />
            <Toggle label="Can be exchanged" disabled={locked} {...form.toggle('exchange_eligible')} />
          </Panel>
        </div>
      </div>
    </form>
  )
}

export default function SubmissionEditor() {
  const { id } = useParams()
  const product = useFetch(api, id ? `/vendor/submissions/${id}` : null)
  const lookups = useFetch(api, '/vendor/lookups')
  if (id && !product.data) return <Loaded state={product} />
  return <Loaded state={lookups}>{(data) => <Editor product={product.data} lookups={data} />}</Loaded>
}
