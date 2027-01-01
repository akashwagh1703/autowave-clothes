import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { MessagesSquare, Plus } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ThreadPanel } from '@ui/Messages.jsx'
import { Badge, Button, PageHeader } from '@ui/ui.jsx'
import { dateTime, humanize, options } from '@ui/lib.js'
import { useList } from '@ui/hooks.js'
import { useSession } from '@ui/context.js'
import api from '../api.js'

const TOPICS = options(['order', 'stock', 'return', 'settlement', 'other'])

export default function Messages() {
  const { id } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const list = useList(api, '/vendor/messages')
  const { refreshCounters } = useSession()
  const [writing, setWriting] = useState(false)
  const close = () => { setWriting(false); navigate({ pathname: '/messages', search }) }

  return (
    <>
      <PageHeader title="Messages" subtitle="Questions about orders, stock, returns and payments go to AutoWave">
        <Button icon={Plus} onClick={() => setWriting(true)}>New message</Button>
      </PageHeader>
      <div className="panel">
        <FilterBar list={list} filters={[{ key: 'status', label: 'Status', items: options(['open', 'closed']) }]} />
        <DataTable
          list={list}
          onRowClick={(row) => navigate({ pathname: `/messages/${row.id}`, search })}
          empty={{ icon: MessagesSquare, title: 'No messages yet', body: 'Write to AutoWave here when you need help.' }}
          columns={[
            { key: 'topic', label: 'Subject', render: (row) => <><b className="text-teal-dark">{humanize(row.topic)}</b><span className="block text-[12.5px] text-muted">{row.supplier_order_number || row.reference}</span></> },
            { key: 'preview', label: 'Last message', wide: true, render: (row) => <span className="block max-w-md truncate">{row.preview}</span> },
            { key: 'last_message_at', label: 'Updated', render: (row) => dateTime(row.last_message_at) },
            { key: 'status', label: 'Status', render: (row) => (row.status === 'closed' ? <Badge>Closed</Badge> : row.needs_reply ? <Badge tone="warn">Reply needed</Badge> : <Badge tone="info">With AutoWave</Badge>) },
          ]}
        />
      </div>
      {(id || writing) && (
        <ThreadPanel
          key={id || 'new'}
          api={api}
          base="/vendor/messages"
          thread={id ? { id: Number(id) } : { title: 'Message AutoWave' }}
          topics={TOPICS}
          onClose={close}
          onChanged={() => { list.reload(); refreshCounters() }}
          about={(data) => data.supplier_order_id && <Link className="font-semibold text-teal-dark underline" to={`/orders/${data.supplier_order_id}`}>Open order {data.supplier_order_number}</Link>}
        />
      )}
    </>
  )
}
