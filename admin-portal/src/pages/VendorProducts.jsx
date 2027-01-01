import { useState } from 'react'
import { Boxes, Plus } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Badge, Button, Notice, PageHeader, SidePanel } from '@ui/ui.jsx'
import { Input, SearchPicker, Select, Toggle } from '@ui/form.jsx'
import { date, money, number } from '@ui/lib.js'
import { useAction, useFetch, useForm, useList } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const stockRow = (variant, stock) => ({ product_variant_id: variant.id, size: variant.size, colour: variant.colour, quantity: stock?.quantity ?? 0, reserved: stock?.reserved_quantity ?? 0 })

function MappingForm({ record, vendors, onClose, onSaved }) {
  const editing = Boolean(record.id)
  const [product, setProduct] = useState(record.product || null)
  const form = useForm({
    vendor_id: record.vendor_id || '', product_id: record.product_id || '', supplier_sku: record.supplier_sku || '', supplier_cost: record.supplier_cost || '',
    priority: record.priority || 1, is_active: record.is_active ?? true,
    stocks: (record.stocks || []).map((row) => stockRow({ id: row.product_variant_id, size: row.size, colour: row.colour }, row)),
  })
  const { values, errors } = form
  const { toast } = useFeedback()
  const margin = product && Number(values.supplier_cost) > 0 ? Number(product.selling_price) - Number(values.supplier_cost) : null

  const save = form.submit(async (data) => {
    const body = { supplier_sku: data.supplier_sku, supplier_cost: data.supplier_cost, priority: data.priority, is_active: data.is_active, stocks: data.stocks.map(({ product_variant_id, quantity }) => ({ product_variant_id, quantity: quantity === '' ? 0 : quantity })) }
    const response = editing
      ? await api.put(`/admin/supplier-products/${record.id}`, body)
      : await api.post('/admin/supplier-products', { ...body, vendor_id: data.vendor_id, product_id: data.product_id })
    toast(response.data.message)
    onSaved()
  }, (data) => ({
    vendor_id: data.vendor_id ? '' : 'Choose a vendor.',
    product_id: data.product_id ? '' : 'Choose a product.',
    supplier_sku: data.supplier_sku.trim() ? '' : 'Enter the vendor SKU.',
    supplier_cost: Number(data.supplier_cost) > 0 ? '' : 'Enter the vendor cost.',
    ...Object.fromEntries(data.stocks.map((row, index) => [`stocks.${index}.quantity`, Number(row.quantity) < row.reserved ? `${row.reserved} reserved for orders` : ''])),
  }))

  function chooseProduct(row) {
    setProduct(row)
    form.set('product_id', row.id)
    form.set('stocks', row.variants.map((variant) => stockRow(variant)))
  }

  return (
    <SidePanel open onClose={onClose} title={editing ? product?.name : 'Link a product to a vendor'} subtitle={editing && record.vendor} locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={form.saving}>{editing ? 'Save changes' : 'Link product'}</Button></>}>
      <div className="grid gap-4">
        {!editing && <>
          <Select label="Vendor" required placeholder="Choose a vendor" items={vendors.filter((row) => row.status === 'active').map((row) => ({ value: row.id, label: row.business_name }))} {...form.bind('vendor_id')} />
          <SearchPicker label="Product" required error={errors.product_id} placeholder="Type a product name or SKU" selected={product?.name} load={(q) => api.get('/admin/lookups/products', { params: { q } }).then((response) => response.data.data)} onSelect={chooseProduct} render={(row) => <><b className="block truncate">{row.name}</b><span className="text-[12.5px] text-muted">{row.sku} · {money(row.selling_price)}</span></>} />
        </>}
        <div className="grid grid-cols-2 items-start gap-4">
          <Input label="Vendor SKU" required {...form.bind('supplier_sku')} />
          <Input label="Vendor cost" required prefix="₹" type="number" min="0" step="0.01" hint={margin !== null ? `${money(margin)} margin per piece at ${money(product.selling_price)}` : 'Paid to the vendor per piece'} {...form.bind('supplier_cost')} />
          <Input label="Priority" type="number" min="1" max="99" hint="1 gets orders first" {...form.bind('priority')} />
        </div>
        {margin !== null && margin < 0 && <Notice title="This product sells at a loss">The vendor cost is higher than the selling price.</Notice>}
        <Toggle label="Send orders to this vendor" hint="Turn off to pause this product for the vendor" {...form.toggle('is_active')} />
        {values.stocks.length > 0 && (
          <section>
            <h3 className="mb-2 text-[14.5px]">Stock</h3>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {values.stocks.map((row, index) => (
                <li key={row.product_variant_id} className="flex items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1"><b>{row.size}</b> / {row.colour}{row.reserved > 0 && <span className="block text-[12.5px] text-muted">{row.reserved} reserved for orders</span>}</span>
                  <div className="w-28"><Input type="number" min={row.reserved} aria-label={`Stock for ${row.size} ${row.colour}`} value={row.quantity} error={errors[`stocks.${index}.quantity`]} onChange={(event) => form.set('stocks', (current) => current.map((item, position) => (position === index ? { ...item, quantity: event.target.value } : item)))} /></div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </SidePanel>
  )
}

export default function VendorProducts() {
  const list = useList(api, '/admin/supplier-products')
  const lookups = useFetch(api, '/admin/lookups')
  const [editing, setEditing] = useState(null)
  const { run } = useAction()
  const vendors = lookups.data?.vendors || []

  async function open(row) {
    // Fetch the product's current variants so newly added sizes can get stock too.
    const response = await run('open', () => api.get('/admin/lookups/products', { params: { q: row.product.sku } }))
    if (!response) return
    const variants = response.data.data.find((item) => item.id === row.product_id)?.variants || []
    const known = new Set(row.stocks.map((stock) => stock.product_variant_id))
    setEditing({ ...row, stocks: [...row.stocks, ...variants.filter((variant) => !known.has(variant.id)).map((variant) => ({ product_variant_id: variant.id, size: variant.size, colour: variant.colour }))] })
  }
  async function toggle(row, active) {
    if (await run('toggle', () => api.put(`/admin/supplier-products/${row.id}`, { is_active: active }), active ? 'Vendor gets orders for this product' : 'Product paused for this vendor')) list.reload()
  }

  return (
    <>
      <PageHeader title="Vendor stock" subtitle="Which vendor supplies each product, at what cost, and how many they have"><Button icon={Plus} onClick={() => setEditing({})}>Link product</Button></PageHeader>
      <div className="panel">
        <FilterBar list={list} placeholder="Product, SKU or vendor SKU" filters={[
          { key: 'vendor_id', label: 'Vendor', items: vendors.map((row) => ({ value: row.id, label: row.business_name })) },
          { key: 'stock', label: 'Stock', items: [{ value: 'low', label: 'Low (5 or less in a size)' }] },
          { key: 'active', label: 'Orders', items: [{ value: '1', label: 'Receiving orders' }, { value: '0', label: 'Paused' }] },
          ...(list.query.product_id ? [{ key: 'product_id', label: 'Product', items: [{ value: list.query.product_id, label: list.rows[0]?.product?.name || `#${list.query.product_id}` }] }] : []),
        ]} />
        <DataTable
          list={list}
          onRowClick={open}
          empty={{ icon: Boxes, title: 'No products linked yet', body: 'Link products to vendors so paid orders know where to go.', children: <Button icon={Plus} onClick={() => setEditing({})}>Link product</Button> }}
          columns={[
            { key: 'product', label: 'Product', render: (row) => <><b className="text-teal-dark">{row.product?.name || 'Deleted product'}</b><span className="block text-[12.5px] text-muted">{row.product?.sku}</span></> },
            { key: 'vendor', label: 'Vendor', render: (row) => <>{row.vendor}<span className="block text-[12.5px] text-muted">{row.supplier_sku}</span></> },
            { key: 'priority', label: 'Priority', sort: 'priority', align: 'right' },
            { key: 'supplier_cost', label: 'Cost', sort: 'supplier_cost', align: 'right', render: (row) => <>{money(row.supplier_cost)}{row.product && Number(row.supplier_cost) > Number(row.product.selling_price) && <span className="block"><Badge tone="bad">Above price</Badge></span>}</> },
            { key: 'on_hand', label: 'On hand', align: 'right', render: (row) => <>{number(row.on_hand)}{row.reserved > 0 && <span className="block text-[12.5px] text-muted">{number(row.reserved)} reserved</span>}</> },
            { key: 'stock_verified_at', label: 'Stock checked', sort: 'stock_verified_at', wide: true, render: (row) => date(row.stock_verified_at) },
            { key: 'is_active', label: 'Orders', render: (row) => <Toggle compact label={`Send orders for ${row.product?.name} to ${row.vendor}`} checked={row.is_active} onChange={(checked) => toggle(row, checked)} /> },
          ]}
        />
      </div>
      {editing && <MappingForm record={editing} vendors={vendors} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
