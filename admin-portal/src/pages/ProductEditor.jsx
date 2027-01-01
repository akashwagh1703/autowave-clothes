import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ExternalLink, ImagePlus, Plus, Save, Star, Trash2, X } from 'lucide-react'
import { Badge, Button, IconButton, Loaded, Modal, Notice, PageHeader, Panel, Status } from '@ui/ui.jsx'
import { Field, Input, Select, Textarea, Toggle } from '@ui/form.jsx'
import { errorMessage, money, number, options } from '@ui/lib.js'
import { useAction, useFetch, useForm, useUnsavedWarning } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const STORE = import.meta.env.VITE_STORE_URL || 'http://localhost:3000'
const COLLECTIONS = ['cotton', 'matching']
const BLANK = {
  category_id: '', name: '', sku: '', audience: 'women', short_description: '', description: '', fabric: '', print_name: '', wash_care: '',
  shipping_info: '', mrp: '', selling_price: '', status: 'draft', is_featured: false, is_trending: false, is_new_arrival: true, is_best_seller: false,
  return_eligible: true, exchange_eligible: true, homepage_sort: 0, seo_title: '', seo_description: '', collections: [],
  variants: [{ size: 'M', colour: '', colour_hex: '#ffffff', selling_price: null, mrp: null, is_active: true }],
}

function Variants({ form }) {
  const rows = form.values.variants
  const change = (index, patch) => form.set('variants', (current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)))
  const add = () => form.set('variants', (current) => [...current, { size: '', colour: current.at(-1)?.colour || '', colour_hex: current.at(-1)?.colour_hex || '#ffffff', selling_price: null, mrp: null, is_active: true }])
  const remove = (index) => form.set('variants', (current) => current.filter((_, position) => position !== index))
  const error = (index, name) => form.errors[`variants.${index}.${name}`]

  return (
    <Panel title="Sizes and colours" action={<Button variant="secondary" size="sm" icon={Plus} onClick={add}>Add variant</Button>} flush>
      <p className="px-4 pt-3 text-[13px] text-muted">Leave the price empty to use the product price. Turn a variant off to stop selling it.</p>
      <ul className="divide-y divide-line">
        {rows.map((row, index) => (
          <li key={row.id || `new-${index}`} className={`grid grid-cols-2 items-start gap-3 px-4 py-3 md:grid-cols-[1fr_1.4fr_1fr_1fr_auto] ${row.is_active ? '' : 'bg-well'}`}>
            <Input label="Size" value={row.size} error={error(index, 'size')} onChange={(event) => change(index, { size: event.target.value })} />
            <Field label="Colour" error={error(index, 'colour') || error(index, 'colour_hex')} htmlFor={`colour-${index}`}>
              <div className="flex gap-2">
                <input type="color" aria-label="Colour swatch" className="h-[38px] w-11 flex-none cursor-pointer rounded-lg border border-line-strong bg-white p-1" value={row.colour_hex || '#ffffff'} onChange={(event) => change(index, { colour_hex: event.target.value })} />
                <input id={`colour-${index}`} className="control" aria-invalid={error(index, 'colour') ? true : undefined} value={row.colour} onChange={(event) => change(index, { colour: event.target.value })} />
              </div>
            </Field>
            <Input label="Price" prefix="₹" type="number" min="0" step="0.01" placeholder={String(form.values.selling_price || '')} value={row.selling_price ?? ''} error={error(index, 'selling_price')} onChange={(event) => change(index, { selling_price: event.target.value === '' ? null : event.target.value })} />
            <Input label="Original price" prefix="₹" type="number" min="0" step="0.01" placeholder={String(form.values.mrp || '')} value={row.mrp ?? ''} error={error(index, 'mrp')} onChange={(event) => change(index, { mrp: event.target.value === '' ? null : event.target.value })} />
            <div className="col-span-2 flex items-center justify-end gap-2 md:col-span-1 md:h-[38px] md:self-start md:mt-[27px]">
              {row.id && <Badge tone={row.stock > 0 ? 'plain' : 'bad'}>{number(row.stock)} in stock</Badge>}
              {row.id
                ? <Toggle compact label={`Sell ${row.size} ${row.colour}`} checked={row.is_active} onChange={(checked) => change(index, { is_active: checked })} />
                : <IconButton icon={Trash2} label="Remove variant" disabled={rows.length === 1} onClick={() => remove(index)} />}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function Photos({ product, onChange }) {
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
        const response = await api.post(`/admin/products/${product.id}/media`, body)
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
    <Panel title="Photos and video" action={<Button variant="secondary" size="sm" icon={ImagePlus} loading={Boolean(progress)} onClick={() => input.current.click()}>{progress || 'Upload'}</Button>}>
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4" className="sr-only" aria-label="Product photos" onChange={upload} />
      {product.media.length === 0 ? <p className="text-muted">No photos yet. The first photo becomes the main one.</p> : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-3">
          {product.media.map((item) => (
            <li key={item.id} className="relative overflow-hidden rounded-lg border border-line bg-well" style={{ aspectRatio: '4 / 5' }}>
              {item.kind === 'video' ? <video src={item.url} muted className="h-full w-full object-cover" /> : <img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />}
              {item.is_primary && <span className="absolute top-1.5 left-1.5"><Badge tone="teal">Main</Badge></span>}
              <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-white/90 py-1">
                {!item.is_primary && item.kind === 'image' && <IconButton icon={Star} size={15} className="h-7 w-7" label="Use as main photo" disabled={Boolean(busy)} onClick={() => act('primary', () => api.put(`/admin/products/${product.id}/media/${item.id}/primary`))} />}
                <IconButton icon={Trash2} size={15} className="h-7 w-7" label="Remove" disabled={Boolean(busy)} onClick={async () => { if (await confirm({ title: 'Remove this photo?', body: 'It disappears from the product page straight away.', action: 'Remove', danger: true })) act('delete', () => api.delete(`/admin/products/${product.id}/media/${item.id}`)) }} />
              </div>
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
  const [media, setMedia] = useState(product?.media || [])
  const [current, setCurrent] = useState(product)
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState(product?.review_note || '')
  const { busy, run } = useAction()
  const form = useForm(product || BLANK)
  const { values, errors } = form
  const range = lookups.price_range
  useUnsavedWarning(form.dirty)

  const categories = lookups.categories.filter((row) => row.audience === values.audience)
  useEffect(() => {
    if (values.category_id && !categories.some((row) => String(row.id) === String(values.category_id))) form.set('category_id', '')
  })

  const save = form.submit(async (data) => {
    const { media: _media, suppliers: _suppliers, offers: _offers, updated_at: _updated, slug: _slug, id: _id, submitted_by: _vendor, submitted_by_vendor_id: _vendorId, submitted_at: _submitted, review_note: _note, ...body } = data
    const response = current ? await api.put(`/admin/products/${current.id}`, body) : await api.post('/admin/products', body)
    const saved = response.data.data
    toast(current ? 'Product saved' : 'Product created. Add its photos next.')
    if (!current) return navigate(`/products/${saved.id}`, { replace: true })
    setCurrent(saved)
    form.reset(saved)
  }, (data) => {
    const price = Number(data.selling_price)
    return {
      name: data.name.trim().length >= 3 ? '' : 'Enter a product name.',
      category_id: data.category_id ? '' : 'Choose a category.',
      sku: data.sku.trim() ? '' : 'Enter a SKU.',
      selling_price: price >= Number(range.min) && price <= Number(range.max) ? '' : `Enter a price from ${money(range.min)} to ${money(range.max)}.`,
      mrp: Number(data.mrp) >= price ? '' : 'The original price cannot be lower than the selling price.',
      ...Object.fromEntries(data.variants.flatMap((row, index) => [
        [`variants.${index}.size`, row.size.trim() ? '' : 'Enter a size.'],
        [`variants.${index}.colour`, row.colour.trim() ? '' : 'Enter a colour.'],
      ])),
    }
  })
  const discount = Number(values.mrp) > Number(values.selling_price) && Number(values.selling_price) > 0 ? Math.floor((1 - values.selling_price / values.mrp) * 100) : 0

  return (
    <>
    <form onSubmit={save} noValidate>
      <PageHeader back="/products" title={current ? current.name : 'Add product'} subtitle={current && <span className="flex items-center gap-2">{current.sku}<Status value={current.status} /></span>}>
        {current?.status === 'published' && <a className="btn btn-secondary" href={`${STORE}/product/${current.slug}`} target="_blank" rel="noreferrer"><ExternalLink size={16} />View in store</a>}
        {['pending', 'rejected'].includes(current?.status) && <Button variant="secondary" onClick={() => setRejecting(true)}>Send back</Button>}
        {current && current.status !== 'published' && <Button loading={busy === 'publish'} onClick={async () => { if (form.dirty) return toast('Save your changes first, then publish.', 'error'); const response = await run('publish', () => api.put(`/admin/products/${current.id}`, { status: 'published' })); if (response) { toast('Product published'); setCurrent(response.data.data); form.reset(response.data.data) } }}>{current.status === 'pending' ? 'Approve and publish' : 'Publish'}</Button>}
        <Button type="submit" icon={Save} loading={form.saving} disabled={Boolean(current) && !form.dirty}>{current ? (form.dirty ? 'Save changes' : 'Saved') : 'Create product'}</Button>
      </PageHeader>
      {current?.submitted_by && <div className="mb-4"><Notice title={`Submitted by ${current.submitted_by}`}>{current.status === 'pending' ? 'Review the details, edit anything needed, then publish. The vendor cannot publish this product.' : current.review_note || 'This product came from a vendor.'}</Notice></div>}
      <div className="grid items-start gap-4 xl:grid-cols-[1.75fr_1fr]">
        <div className="grid gap-4">
          <Panel title="Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Product name" required maxLength={180} className="sm:col-span-2" {...form.bind('name')} />
              <Select label="Audience" required items={options(['women', 'girls', 'kids'])} {...form.bind('audience')} />
              <Select label="Category" required placeholder="Choose a category" items={categories.map((row) => ({ value: row.id, label: row.is_active ? row.name : `${row.name} (hidden)` }))} {...form.bind('category_id')} />
              <Input label="SKU" required maxLength={60} hint="Letters, numbers, dashes and underscores" {...form.bind('sku')} />
              <Input label="Fabric" {...form.bind('fabric')} />
              <Input label="Print or pattern" {...form.bind('print_name')} />
              <Input label="Wash care" {...form.bind('wash_care')} />
              <Input label="Short description" className="sm:col-span-2" maxLength={500} {...form.bind('short_description')} />
              <Textarea label="Full description" className="sm:col-span-2" rows={5} {...form.bind('description')} />
              <Input label="Shipping note" className="sm:col-span-2" {...form.bind('shipping_info')} />
            </div>
          </Panel>
          <Panel title="Price">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Selling price" required prefix="₹" type="number" min="0" step="0.01" hint={`From ${money(range.min)} to ${money(range.max)} for one piece`} {...form.bind('selling_price')} />
              <Input label="Original price" required prefix="₹" type="number" min="0" step="0.01" hint={discount > 0 ? `Customers see ${discount}% off` : 'Shown crossed out when it is higher'} {...form.bind('mrp')} />
            </div>
          </Panel>
          <Variants form={form} />
          {errors.variants && <p role="alert" className="font-medium text-danger">{errors.variants}</p>}
          <Panel title="Search engine listing">
            <div className="grid gap-4">
              <Input label="Page title" maxLength={180} placeholder={values.name} {...form.bind('seo_title')} />
              <Textarea label="Page description" maxLength={320} hint={`${(values.seo_description || '').length} of 320 characters`} {...form.bind('seo_description')} />
            </div>
          </Panel>
        </div>
        <div className="grid gap-4">
          <Panel title="Visibility">
            <Select label="Status" items={[{ value: 'draft', label: 'Draft: hidden from the store' }, { value: 'pending', label: 'Waiting for approval: hidden from the store' }, { value: 'rejected', label: 'Sent back to the vendor' }, { value: 'published', label: 'Published: on sale' }, { value: 'archived', label: 'Archived: no longer sold' }]} {...form.bind('status')} />
            <div className="mt-3 divide-y divide-line">
              <Toggle label="Best seller" {...form.toggle('is_best_seller')} />
              <Toggle label="New arrival" {...form.toggle('is_new_arrival')} />
              <Toggle label="Featured" {...form.toggle('is_featured')} />
              <Toggle label="Trending" {...form.toggle('is_trending')} />
            </div>
          </Panel>
          {current ? <Photos product={{ ...current, media }} onChange={setMedia} /> : <Panel title="Photos and video"><p className="text-muted">Create the product first, then add its photos here.</p></Panel>}
          <Panel title="Homepage">
            <Field label="Collections">
              <div className="flex flex-wrap gap-2">
                {[...new Set([...COLLECTIONS, ...values.collections])].map((name) => {
                  const on = values.collections.includes(name)
                  return <button key={name} type="button" aria-pressed={on} className={`btn btn-sm capitalize ${on ? 'btn-primary' : 'btn-secondary'}`} onClick={() => form.set('collections', (list) => (on ? list.filter((item) => item !== name) : [...list, name]))}>{name}{on && <X size={13} />}</button>
                })}
              </div>
            </Field>
            <Input label="Position" className="mt-4" type="number" min="0" hint="Lower numbers come first" {...form.bind('homepage_sort')} />
          </Panel>
          <Panel title="Returns">
            <Toggle label="Can be returned" {...form.toggle('return_eligible')} />
            <Toggle label="Can be exchanged" {...form.toggle('exchange_eligible')} />
          </Panel>
          {current && (
            <Panel title="Vendors" action={<Link className="btn btn-ghost btn-sm" to={`/vendor-products?product_id=${current.id}`}>Manage</Link>}>
              {current.status === 'published' && <p className="mb-3 text-[13px] text-muted">Published products are offered to every vendor. A vendor can accept, then you select who supplies it.</p>}
              {(current.offers || []).length > 0 && (
                <ul className="mb-3 grid gap-2.5">
                  {current.offers.map((offer) => (
                    <li key={offer.id} className="flex items-start justify-between gap-3">
                      <span>
                        <b className="block">{offer.vendor}</b>
                        <span className="text-[12.5px] text-muted">{offer.status === 'offered' ? 'Waiting for the vendor' : offer.status === 'accepted' ? 'Accepted, waiting for you' : offer.status === 'selected' ? 'Selected' : 'Declined'}{offer.supplier_cost ? ` · ${money(offer.supplier_cost)}` : ''}</span>
                      </span>
                      {offer.status === 'accepted'
                        ? <Button size="sm" loading={busy === `select-${offer.id}`} onClick={async () => { const response = await run(`select-${offer.id}`, () => api.post(`/admin/products/${current.id}/offers/${offer.id}/select`)); if (response) { toast(response.data.message); setCurrent(response.data.data); form.reset(response.data.data) } }}>Select</Button>
                        : <Status value={offer.status} label={offer.status === 'offered' ? 'Offered' : offer.status === 'selected' ? 'Selected' : 'Declined'} />}
                    </li>
                  ))}
                </ul>
              )}
              {current.suppliers.length === 0 && (current.offers || []).length === 0 ? <p className="text-muted">No vendor supplies this product, so it cannot be ordered yet.</p> : (
                <ul className="grid gap-2.5">{current.suppliers.filter((row) => row.is_active || !(current.offers || []).some((offer) => offer.vendor_id === row.vendor_id && offer.status === 'accepted')).map((row) => <li key={row.id} className="flex justify-between gap-3"><span><b className="block">{row.vendor}</b><span className="text-[12.5px] text-muted">Priority {row.priority}{!row.is_active && ' · paused'}</span></span><span className="tabular">{money(row.supplier_cost)}</span></li>)}</ul>
              )}
            </Panel>
          )}
        </div>
      </div>
    </form>
    <Modal open={rejecting} onClose={() => setRejecting(false)} title="Send this product back" subtitle="The vendor can edit it and send it again" onSubmit={async (event) => { event.preventDefault(); event.stopPropagation(); if (note.trim().length < 3) return toast('Write what needs to change.', 'error'); const response = await run('reject', () => api.post(`/admin/products/${current.id}/reject`, { review_note: note.trim() })); if (response) { toast(response.data.message); setRejecting(false); setCurrent(response.data.data); form.reset(response.data.data) } }} footer={<><Button variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button><Button type="submit" loading={busy === 'reject'}>Send back</Button></>}>
      <Textarea label="What needs to change" required rows={4} value={note} onChange={(event) => setNote(event.target.value)} />
    </Modal>
    </>
  )
}

export default function ProductEditor() {
  const { id } = useParams()
  const product = useFetch(api, id ? `/admin/products/${id}` : null)
  const lookups = useFetch(api, '/admin/lookups')
  if (id && !product.data) return <Loaded state={product} />
  return <Loaded state={lookups}>{(data) => <Editor product={product.data} lookups={data} />}</Loaded>
}
