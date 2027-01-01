import { useNavigate } from 'react-router-dom'
import { Plus, Shirt } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Button, PageHeader, Status, Tabs, Thumb } from '@ui/ui.jsx'
import { date, money } from '@ui/lib.js'
import { useList } from '@ui/hooks.js'
import api from '../api.js'

export default function Submissions() {
  const navigate = useNavigate()
  const list = useList(api, '/vendor/submissions')

  return (
    <>
      <PageHeader title="Add products" subtitle="Send nightwear for AutoWave to review. Only they can publish it on the store.">
        <Button icon={Plus} to="/submissions/new">Add product</Button>
      </PageHeader>
      <div className="panel">
        <Tabs label="Product status" value={list.query.status || ''} onChange={(status) => list.set({ status })} items={[{ value: '', label: 'All' }, { value: 'pending', label: 'Waiting for approval' }, { value: 'rejected', label: 'Needs changes' }, { value: 'published', label: 'Published' }]} />
        <FilterBar list={list} placeholder="Product name or SKU" filters={[]} />
        <DataTable
          list={list}
          onRowClick={(row) => navigate(`/submissions/${row.id}`)}
          empty={{ icon: Shirt, title: 'No products sent yet', body: 'Add a nightwear product. AutoWave reviews it, can edit it, and publishes it when it is ready.', children: <Button icon={Plus} to="/submissions/new">Add product</Button> }}
          columns={[
            { key: 'name', label: 'Product', sort: 'name', render: (row) => <span className="flex items-center gap-3"><Thumb src={row.image_url} /><span className="min-w-0"><b className="block text-teal-dark">{row.name}</b><span className="text-[12.5px] text-muted">{row.sku} · {row.variants_count} variants</span></span></span> },
            { key: 'category', label: 'Category', render: (row) => <>{row.category}<span className="block text-[12.5px] capitalize text-muted">{row.audience}</span></> },
            { key: 'selling_price', label: 'Price', sort: 'selling_price', align: 'right', render: (row) => money(row.selling_price) },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} label={row.status === 'pending' ? 'Waiting for approval' : row.status === 'rejected' ? 'Needs changes' : undefined} /> },
            { key: 'updated_at', label: 'Updated', sort: 'updated_at', wide: true, render: (row) => date(row.updated_at) },
          ]}
        />
      </div>
    </>
  )
}
