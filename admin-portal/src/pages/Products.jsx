import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, Download, EyeOff, FileUp, Pencil, Plus, Send, Shirt } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ActionMenu, Badge, Button, Modal, PageHeader, Status, Tabs, Thumb } from '@ui/ui.jsx'
import { date, download, errorMessage, money, options } from '@ui/lib.js'
import { useAction, useFetch, useList } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const FLAGS = [
  { value: 'is_best_seller', label: 'Best seller' },
  { value: 'is_new_arrival', label: 'New arrival' },
  { value: 'is_featured', label: 'Featured' },
  { value: 'is_trending', label: 'Trending' },
]

function ImportDialog({ open, onClose, onDone }) {
  const input = useRef(null)
  const [file, setFile] = useState(null)
  const [problem, setProblem] = useState({ message: '', rows: [] })
  const [busy, setBusy] = useState(false)
  const { toast } = useFeedback()
  const { run } = useAction()

  function close() { setFile(null); setProblem({ message: '', rows: [] }); onClose() }
  async function upload(event) {
    event.preventDefault()
    if (!file) return setProblem({ message: 'Choose a CSV file first.', rows: [] })
    const body = new FormData()
    body.append('file', file)
    setBusy(true)
    setProblem({ message: '', rows: [] })
    try {
      const response = await api.post('/admin/products/import', body)
      toast(response.data.message)
      close()
      onDone()
    } catch (error) {
      const rows = error.response?.data?.errors
      setProblem({ message: errorMessage(error), rows: Array.isArray(rows) ? rows : [] })
    } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={close} title="Import products" subtitle="Add many products from one CSV file" locked={busy} onSubmit={upload} footer={<><Button variant="secondary" onClick={close}>Close</Button><Button type="submit" icon={FileUp} loading={busy}>Import</Button></>}>
      <ol className="grid gap-4">
        <li><b>1. Download the template.</b><p className="mb-2 text-muted">Use one row per size and colour. Rows with the same SKU become one product.</p><Button variant="secondary" size="sm" icon={Download} onClick={() => run('template', () => download(api, '/admin/products/import-template', {}, 'product-import-template.csv'))}>Template</Button></li>
        <li>
          <b>2. Choose your file.</b>
          <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="CSV file" onChange={(event) => { setFile(event.target.files?.[0] || null); setProblem({ message: '', rows: [] }); event.target.value = '' }} />
          <button type="button" onClick={() => input.current.click()} className="mt-2 w-full rounded-lg border border-dashed border-line-strong bg-well px-4 py-5 text-center font-semibold text-teal-dark hover:bg-teal-soft">{file ? file.name : 'Choose CSV file'}</button>
        </li>
      </ol>
      {problem.message && (
        <div role="alert" className="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">
          <p className="font-semibold">{problem.message}</p>
          {problem.rows.length > 0 && <ul className="mt-2 max-h-44 overflow-y-auto text-[13px]">{problem.rows.map((row, index) => <li key={index}>Row {row.row}: {row.error}</li>)}</ul>}
        </div>
      )}
    </Modal>
  )
}

export default function Products() {
  const navigate = useNavigate()
  const list = useList(api, '/admin/products')
  const lookups = useFetch(api, '/admin/lookups')
  const [picked, setPicked] = useState([])
  const [importing, setImporting] = useState(false)
  const { busy, run } = useAction()
  const { confirm } = useFeedback()

  async function setStatus(ids, status) {
    if (status === 'archived' && !(await confirm({ title: `Archive ${ids.length} product(s)?`, body: 'They leave the store. Past orders keep their details, and you can publish them again later.', action: 'Archive', danger: true }))) return
    if (await run(status, () => api.post('/admin/products/bulk', { ids, status }))) { setPicked([]); list.reload() }
  }

  return (
    <>
      <PageHeader title="Products" subtitle="Everything sold on the store">
        <Button variant="secondary" icon={FileUp} onClick={() => setImporting(true)}>Import</Button>
        <Button icon={Plus} to="/products/new">Add product</Button>
      </PageHeader>
      <div className="panel">
        <Tabs label="Product status" value={list.query.status || ''} onChange={(status) => { setPicked([]); list.set({ status, offers: '' }) }} items={[{ value: '', label: 'All' }, { value: 'pending', label: 'To approve' }, ...options(['published', 'draft', 'rejected', 'archived'])]} />
        {list.query.offers === 'accepted' && <p className="border-b border-line px-4 py-2 text-[13px] text-muted">Showing products a vendor accepted. Open one and select the vendor.</p>}
        <FilterBar list={list} placeholder="Product name or SKU" filters={[
          { key: 'category_id', label: 'Category', items: (lookups.data?.categories || []).map((row) => ({ value: row.id, label: row.name })) },
          { key: 'audience', label: 'Audience', items: options(['women', 'girls', 'kids']) },
          { key: 'stock', label: 'Stock', items: [{ value: 'in', label: 'In stock' }, { value: 'low', label: 'Low (10 or less)' }, { value: 'out', label: 'Out of stock' }] },
          { key: 'flag', label: 'Label', items: FLAGS },
        ]} />
        {picked.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-teal-soft px-4 py-2">
            <b className="mr-2 text-teal-dark">{picked.length} selected</b>
            <Button size="sm" variant="secondary" icon={Send} loading={busy === 'published'} onClick={() => setStatus(picked, 'published')}>Publish</Button>
            <Button size="sm" variant="secondary" icon={EyeOff} loading={busy === 'draft'} onClick={() => setStatus(picked, 'draft')}>Unpublish</Button>
            <Button size="sm" variant="danger-soft" icon={Archive} loading={busy === 'archived'} onClick={() => setStatus(picked, 'archived')}>Archive</Button>
            <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Clear</Button>
          </div>
        )}
        <DataTable
          list={list}
          selection={{ value: picked, onChange: setPicked }}
          onRowClick={(row) => navigate(`/products/${row.id}`)}
          empty={{ icon: Shirt, title: 'No products yet', body: 'Add your first product or import a CSV file.', children: <Button icon={Plus} to="/products/new">Add product</Button> }}
          columns={[
            { key: 'name', label: 'Product', sort: 'name', render: (row) => <span className="flex items-center gap-3"><Thumb src={row.image_url} /><span className="min-w-0"><b className="block text-teal-dark">{row.name}</b><span className="text-[12.5px] text-muted">{row.sku} · {row.variants_count} variants{row.submitted_by ? ` · ${row.submitted_by}` : ''}</span></span></span> },
            { key: 'category', label: 'Category', render: (row) => <>{row.category}<span className="block text-[12.5px] text-muted capitalize">{row.audience}</span></> },
            { key: 'labels', label: 'Labels', wide: true, render: (row) => <span className="flex max-w-48 flex-wrap gap-1">{FLAGS.filter((flag) => row[flag.value]).map((flag) => <Badge key={flag.value} tone="teal">{flag.label}</Badge>)}</span> },
            { key: 'stock', label: 'Free stock', sort: 'stock', align: 'right', render: (row) => (row.stock <= 0 ? <Badge tone="bad">Out</Badge> : row.stock <= 10 ? <Badge tone="warn">{row.stock}</Badge> : row.stock) },
            { key: 'selling_price', label: 'Price', sort: 'selling_price', align: 'right', render: (row) => <><b>{money(row.selling_price)}</b>{Number(row.mrp) > Number(row.selling_price) && <s className="block text-[12.5px] text-muted">{money(row.mrp)}</s>}</> },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} label={row.status === 'pending' ? 'To approve' : undefined} /> },
            { key: 'updated_at', label: 'Updated', sort: 'updated_at', wide: true, render: (row) => date(row.updated_at) },
          ]}
          actions={(row) => <ActionMenu label={`Actions for ${row.name}`} items={[
            { icon: Pencil, label: 'Edit', onClick: () => navigate(`/products/${row.id}`) },
            row.status !== 'published' && { icon: Send, label: row.status === 'pending' ? 'Approve and publish' : 'Publish', onClick: () => setStatus([row.id], 'published') },
            row.status === 'published' && { icon: EyeOff, label: 'Unpublish', onClick: () => setStatus([row.id], 'draft') },
            row.status !== 'archived' && { icon: Archive, label: 'Archive', danger: true, onClick: () => setStatus([row.id], 'archived') },
          ]} />}
        />
      </div>
      <ImportDialog open={importing} onClose={() => setImporting(false)} onDone={list.reload} />
    </>
  )
}
