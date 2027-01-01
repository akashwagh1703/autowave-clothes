import { useParams } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import { Button, Loaded, Notice, PageHeader, Panel, Status, Thumb } from '@ui/ui.jsx'
import { Input } from '@ui/form.jsx'
import { money } from '@ui/lib.js'
import { useAction, useFetch, useForm } from '@ui/hooks.js'
import { useFeedback, useSession } from '@ui/context.js'
import api from '../api.js'

const LABELS = { offered: 'Waiting for you', accepted: 'Waiting for AutoWave', selected: 'Selected', declined: 'Declined' }

function Editor({ offer, onChange }) {
  const { toast, confirm } = useFeedback()
  const { refreshCounters } = useSession()
  const { busy, run } = useAction()
  const canAnswer = ['offered', 'declined'].includes(offer.status)
  const form = useForm({
    supplier_sku: offer.supplier_sku || '',
    supplier_cost: offer.supplier_cost || '',
    stocks: (offer.variants || []).map((row) => ({ product_variant_id: row.id, size: row.size, colour: row.colour, quantity: row.quantity ?? 0 })),
  })
  const save = form.submit(async (data) => {
    const response = await api.post(`/vendor/offers/${offer.id}/accept`, {
      supplier_sku: data.supplier_sku,
      supplier_cost: data.supplier_cost,
      stocks: data.stocks.map((row) => ({ product_variant_id: row.product_variant_id, quantity: row.quantity === '' ? 0 : Number(row.quantity) })),
    })
    toast(response.data.message)
    onChange(response.data.data)
    refreshCounters()
  }, (data) => ({
    supplier_sku: data.supplier_sku.trim() ? '' : 'Enter your SKU.',
    supplier_cost: Number(data.supplier_cost) > 0 ? '' : 'Enter your cost.',
    ...Object.fromEntries(data.stocks.map((row, index) => [`stocks.${index}.quantity`, /^\d+$/.test(String(row.quantity)) ? '' : 'Enter a whole number.'])),
  }))

  return (
    <>
      <PageHeader back="/offers" title={offer.name} subtitle={<span className="flex items-center gap-2">{offer.sku}<Status value={offer.status} label={LABELS[offer.status]} /></span>}>
        {offer.status === 'offered' && <Button variant="secondary" icon={X} loading={busy === 'decline'} onClick={async () => { if (!await confirm({ title: 'Decline this product?', body: 'You can still accept it later if AutoWave keeps it published.', action: 'Decline' })) return; const response = await run('decline', () => api.post(`/vendor/offers/${offer.id}/decline`)); if (response) { toast(response.data.message); onChange(response.data.data); refreshCounters() } }}>Decline</Button>}
        {canAnswer && <Button type="submit" form="offer-accept" icon={Check} loading={form.saving}>Accept</Button>}
      </PageHeader>
      {offer.status === 'accepted' && <div className="mb-4"><Notice title="Waiting for AutoWave">You accepted this product. AutoWave will select the vendor. You receive orders for it only after they choose you.</Notice></div>}
      {offer.status === 'selected' && <div className="mb-4"><Notice title="You supply this product">Keep the stock up to date on Products and stock.</Notice></div>}
      {offer.status === 'declined' && <div className="mb-4"><Notice title="You declined this product">Accept it if you can supply it now.</Notice></div>}
      <div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Product">
          <div className="flex items-start gap-3">
            <Thumb src={offer.image_url} size={72} />
            <div>
              <b className="block">{offer.name}</b>
              <span className="block text-[13px] text-muted">Store price {money(offer.selling_price)} per piece</span>
            </div>
          </div>
        </Panel>
        <form id="offer-accept" onSubmit={canAnswer ? save : (event) => event.preventDefault()} noValidate>
          <Panel title="Your supply">
            <div className="grid gap-4">
              <Input label="Your SKU" required disabled={!canAnswer} {...form.bind('supplier_sku')} />
              <Input label="Your cost" required disabled={!canAnswer} prefix="₹" type="number" min="0" step="0.01" hint="Cannot be higher than the store price" {...form.bind('supplier_cost')} />
              {(form.values.stocks || []).map((row, index) => (
                <Input key={row.product_variant_id} label={`${row.size} / ${row.colour}`} disabled={!canAnswer} type="number" min="0" value={row.quantity} error={form.errors[`stocks.${index}.quantity`]} onChange={(event) => form.set('stocks', (current) => current.map((item, position) => position === index ? { ...item, quantity: event.target.value } : item))} />
              ))}
            </div>
          </Panel>
        </form>
      </div>
    </>
  )
}

export default function OfferDetail() {
  const { id } = useParams()
  const state = useFetch(api, `/vendor/offers/${id}`)
  return <Loaded state={state}>{(offer) => <Editor key={offer.id + offer.status} offer={offer} onChange={state.setData} />}</Loaded>
}
