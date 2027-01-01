import { useNavigate } from 'react-router-dom'
import { ClipboardList } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { PageHeader, Status, Tabs, Thumb } from '@ui/ui.jsx'
import { date, money } from '@ui/lib.js'
import { useList } from '@ui/hooks.js'
import api from '../api.js'

const LABELS = { offered: 'Waiting for you', accepted: 'Waiting for AutoWave', selected: 'Selected', declined: 'Declined' }

export default function Offers() {
  const navigate = useNavigate()
  const list = useList(api, '/vendor/offers')

  return (
    <>
      <PageHeader title="Available products" subtitle="AutoWave offers published products to you. Accept the ones you can supply. They choose the vendor after that." />
      <div className="panel">
        <Tabs label="Offer status" value={list.query.status || ''} onChange={(status) => list.set({ status })} items={[{ value: '', label: 'All' }, { value: 'offered', label: 'Waiting for you' }, { value: 'accepted', label: 'Waiting for AutoWave' }, { value: 'selected', label: 'Selected' }, { value: 'declined', label: 'Declined' }]} />
        <FilterBar list={list} placeholder="Product name or SKU" filters={[]} />
        <DataTable
          list={list}
          onRowClick={(row) => navigate(`/offers/${row.id}`)}
          empty={{ icon: ClipboardList, title: 'No products here', body: 'When AutoWave publishes a product, it appears here so you can accept or decline it.' }}
          columns={[
            { key: 'name', label: 'Product', render: (row) => <span className="flex items-center gap-3"><Thumb src={row.image_url} /><span className="min-w-0"><b className="block text-teal-dark">{row.name}</b><span className="text-[12.5px] text-muted">{row.sku}</span></span></span> },
            { key: 'selling_price', label: 'Store price', align: 'right', render: (row) => money(row.selling_price) },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} label={LABELS[row.status]} /> },
            { key: 'updated_at', label: 'Updated', sort: 'updated_at', wide: true, render: (row) => date(row.updated_at) },
          ]}
        />
      </div>
    </>
  )
}
