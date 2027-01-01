import { useState } from 'react'
import { History } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Details, PageHeader, SidePanel } from '@ui/ui.jsx'
import { dateTime, humanize, options } from '@ui/lib.js'
import { useList } from '@ui/hooks.js'
import api from '../api.js'

const AREAS = ['order', 'return', 'supplier_order', 'vendor_order', 'conversation', 'product', 'category', 'coupon', 'review', 'vendor', 'supplier_product', 'stock', 'settlement', 'setting', 'seo', 'customer', 'user', 'role']
const show = (value) => (value === null || value === undefined || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value))

function Changes({ log }) {
  const before = log.old_values || {}
  const after = log.new_values || {}
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
  if (!keys.length) return <p className="text-muted">No field changes were recorded for this action.</p>
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {keys.map((key) => (
        <li key={key} className="px-3 py-2.5">
          <b>{humanize(key)}</b>
          <div className="mt-1 grid grid-cols-2 gap-3 text-[13px]">
            <div><span className="text-muted">Before</span><pre className="font-sans break-words whitespace-pre-wrap">{show(before[key])}</pre></div>
            <div><span className="text-muted">After</span><pre className="font-sans break-words whitespace-pre-wrap">{show(after[key])}</pre></div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function ActivityLog() {
  const list = useList(api, '/admin/activity-logs')
  const [selected, setSelected] = useState(null)
  return (
    <>
      <PageHeader title="Activity log" subtitle="Who changed what, and when" />
      <div className="panel">
        <FilterBar list={list} placeholder="Action or person" filters={[
          { key: 'area', label: 'Area', items: options(AREAS) },
          { key: 'actor', label: 'Account type', items: options(['admin', 'vendor', 'customer']) },
          { type: 'dates' },
        ]} />
        <DataTable
          list={list}
          onRowClick={setSelected}
          empty={{ icon: History, title: 'No activity yet' }}
          columns={[
            { key: 'action', label: 'Action', render: (row) => <><b className="text-teal-dark">{humanize(row.action)}</b>{row.entity && <span className="block text-[12.5px] text-muted">{humanize(row.entity.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())} #{row.entity_id}</span>}</> },
            { key: 'user', label: 'By', render: (row) => <>{row.user || 'System'}<span className="block text-[12.5px] text-muted capitalize">{row.actor_type}</span></> },
            { key: 'created_at', label: 'When', sort: 'created_at', render: (row) => dateTime(row.created_at) },
            { key: 'ip_address', label: 'IP address', wide: true },
          ]}
        />
      </div>
      <SidePanel open={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? humanize(selected.action) : ''} subtitle={selected && dateTime(selected.created_at)}>
        {selected && <div className="grid gap-5"><Details items={[['By', selected.user || 'System'], ['IP address', selected.ip_address]]} /><Changes log={selected} /></div>}
      </SidePanel>
    </>
  )
}
