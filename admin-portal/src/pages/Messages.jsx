import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { CheckCheck, MessagesSquare } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ThreadPanel } from '@ui/Messages.jsx'
import { Badge, Button, PageHeader, Tabs } from '@ui/ui.jsx'
import { dateTime, humanize, options } from '@ui/lib.js'
import { useAction, useList } from '@ui/hooks.js'
import { useSession } from '@ui/context.js'
import api from '../api.js'

export function CloseThread({ data, onClosed }) {
  const { busy, run } = useAction()
  if (data.status === 'closed') return null
  async function close() {
    const response = await run('close', () => api.post(`/admin/messages/${data.id}/close`))
    if (response) onClosed(response.data.data)
  }
  return <Button variant="secondary" icon={CheckCheck} loading={busy === 'close'} onClick={close}>Close conversation</Button>
}

export default function Messages() {
  const { id } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const list = useList(api, '/admin/messages')
  const { refreshCounters } = useSession()
  const { channel = '', waiting_on: waitingOn = '' } = list.query
  const waiting = list.meta.waiting || {}
  const changed = () => { list.reload(); refreshCounters() }
  const tab = waitingOn === 'admin' && !channel ? 'waiting' : channel

  return (
    <>
      <PageHeader title="Messages" subtitle="Customers and vendors both talk to AutoWave only, in separate conversations" />
      <div className="panel">
        <Tabs label="Conversations" value={tab} onChange={(value) => list.set({ channel: value === 'waiting' ? '' : value, waiting_on: value === 'waiting' ? 'admin' : '' })} items={[
          { value: '', label: 'All' },
          { value: 'waiting', label: 'Reply needed', count: Number(waiting.customer || 0) + Number(waiting.vendor || 0) },
          { value: 'customer', label: 'Customers', count: waiting.customer },
          { value: 'vendor', label: 'Vendors', count: waiting.vendor },
        ]} />
        <FilterBar list={list} placeholder="Name, mobile, order or reference" filters={[
          { key: 'topic', label: 'Subject', items: options(['cancellation', 'complaint', 'order_help', 'payment', 'order', 'stock', 'return', 'settlement', 'other']) },
          { key: 'status', label: 'Status', items: options(['open', 'closed']) },
          { type: 'dates' },
        ]} />
        <DataTable
          list={list}
          onRowClick={(row) => navigate({ pathname: `/messages/${row.id}`, search })}
          empty={{ icon: MessagesSquare, title: 'No messages yet', body: 'Questions, complaints and cancellation requests from customers, and messages from vendors, appear here.' }}
          columns={[
            { key: 'party', label: 'From', render: (row) => <><b className="text-teal-dark">{row.party}</b><span className="block text-[12.5px] text-muted">{row.channel === 'vendor' ? 'Vendor' : 'Customer'}{row.mobile && ` · ${row.mobile}`}</span></> },
            { key: 'topic', label: 'Subject', render: (row) => <>{humanize(row.topic)}<span className="block text-[12.5px] text-muted">{row.order_number || row.reference}</span></> },
            { key: 'preview', label: 'Last message', wide: true, render: (row) => <span className="block max-w-sm truncate">{row.preview}</span> },
            { key: 'last_message_at', label: 'Updated', sort: 'last_message_at', render: (row) => dateTime(row.last_message_at) },
            { key: 'status', label: 'Status', render: (row) => (row.status === 'closed' ? <Badge>Closed</Badge> : row.waiting_on === 'admin' ? <Badge tone="warn">Reply needed</Badge> : <Badge tone="info">Answered</Badge>) },
          ]}
        />
      </div>
      {id && (
        <ThreadPanel
          key={id}
          api={api}
          base="/admin/messages"
          thread={{ id: Number(id) }}
          onClose={() => navigate({ pathname: '/messages', search })}
          onChanged={changed}
          about={(data) => data.order_id && (
            <p className="rounded-lg bg-well px-3 py-2.5">
              {data.topic === 'cancellation' && data.status === 'open' && 'The customer wants to cancel. Cancel the order to accept, or reply and close this to keep it. '}
              <Link className="font-semibold text-teal-dark underline" to={`/orders/${data.order_id}`}>Open order {data.order_number}</Link>
            </p>
          )}
          actions={(data, setData) => <CloseThread data={data} onClosed={(next) => { setData(next); changed() }} />}
        />
      )}
    </>
  )
}
