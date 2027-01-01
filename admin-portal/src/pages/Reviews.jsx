import { Check, Star, X } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Button, PageHeader, Status, Tabs } from '@ui/ui.jsx'
import { date, options } from '@ui/lib.js'
import { useAction, useList } from '@ui/hooks.js'
import { useSession } from '@ui/context.js'
import api from '../api.js'

const Stars = ({ value }) => (
  <span className="inline-flex gap-0.5" role="img" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((star) => <Star key={star} size={14} className={star <= value ? 'fill-[#d99100] text-[#d99100]' : 'text-line-strong'} />)}
  </span>
)

export default function Reviews() {
  const list = useList(api, '/admin/reviews')
  const { busy, run } = useAction()
  const { refreshCounters } = useSession()
  async function decide(row, status) {
    if (await run(`${status}-${row.id}`, () => api.put(`/admin/reviews/${row.id}`, { status }))) { list.reload(); refreshCounters() }
  }
  return (
    <>
      <PageHeader title="Reviews" subtitle="Only approved reviews appear in the store" />
      <div className="panel">
        <Tabs label="Review status" value={list.query.status || ''} onChange={(status) => list.set({ status })} items={[{ value: '', label: 'All' }, { value: 'pending', label: 'To approve' }, ...options(['approved', 'rejected'])]} />
        <FilterBar list={list} placeholder="Product or review text" filters={[{ key: 'rating', label: 'Rating', items: [5, 4, 3, 2, 1].map((value) => ({ value, label: `${value} star${value > 1 ? 's' : ''}` })) }, { type: 'dates' }]} />
        <DataTable
          list={list}
          empty={{ icon: Star, title: 'No reviews yet', body: 'Customer reviews wait here for approval.' }}
          columns={[
            { key: 'body', label: 'Review', render: (row) => <div className="max-w-lg"><b className="block">{row.title || 'No title'}</b><span className="text-[13.5px] text-muted">{row.body}</span></div> },
            { key: 'rating', label: 'Rating', sort: 'rating', render: (row) => <Stars value={row.rating} /> },
            { key: 'product', label: 'Product', render: (row) => <>{row.product}<span className="block text-[12.5px] text-muted">by {row.customer}</span></> },
            { key: 'created_at', label: 'Date', sort: 'created_at', render: (row) => date(row.created_at) },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} label={row.status === 'pending' ? 'To approve' : undefined} /> },
          ]}
          actions={(row) => <>
            {row.status !== 'approved' && <Button size="sm" variant="secondary" icon={Check} loading={busy === `approved-${row.id}`} onClick={() => decide(row, 'approved')}>Approve</Button>}
            {row.status !== 'rejected' && <Button size="sm" variant="danger-soft" icon={X} loading={busy === `rejected-${row.id}`} onClick={() => decide(row, 'rejected')}>Reject</Button>}
          </>}
        />
      </div>
    </>
  )
}
