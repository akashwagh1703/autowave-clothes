import { useEffect, useRef, useState } from 'react'
import { MessagesSquare, Send } from 'lucide-react'
import { Badge, Button, EmptyState, Loaded, SidePanel } from './ui.jsx'
import { Select, Textarea } from './form.jsx'
import { dateTime, humanize } from './lib.js'
import { useFetch, useForm } from './hooks.js'

/**
 * One conversation with AutoWave Admin. `thread` is `{ id }` for an existing one,
 * or `{ draft, title }` to start one; `topics` lets the writer pick a subject.
 */
export function ThreadPanel({ api, base, thread, topics, onClose, onChanged, actions, about }) {
  const [id, setId] = useState(thread.id)
  const state = useFetch(api, id ? `${base}/${id}` : null)
  const form = useForm({ message: '', topic: topics?.[0]?.value || '' })
  const end = useRef(null)
  const data = state.data
  const count = data?.messages.length

  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [count])

  const send = form.submit(async (values) => {
    const response = id
      ? await api.post(`${base}/${id}/messages`, { message: values.message })
      : await api.post(base, { ...(topics ? { topic: values.topic } : {}), ...thread.draft, message: values.message })
    state.setData(response.data.data)
    setId(response.data.data.id)
    form.reset({ message: '', topic: values.topic })
    onChanged?.()
  }, (values) => ({ message: values.message.trim().length >= 2 ? '' : 'Write a message.' }))

  return (
    <SidePanel
      open
      onClose={onClose}
      locked={form.saving}
      title={data ? (data.party || humanize(data.topic)) : thread.title || 'Conversation'}
      subtitle={data && <span className="flex flex-wrap items-center gap-2">{humanize(data.topic)} · {data.reference}{data.status === 'closed' && <Badge>Closed</Badge>}</span>}
    >
      <div className="grid gap-4">
        {data && about?.(data)}
        {id && (
          <Loaded state={state}>{({ messages }) => (
            <ol className="grid gap-3" aria-label="Messages">
              {messages.map((row) => (
                <li key={row.id} className={`max-w-[88%] rounded-lg px-3.5 py-2.5 ${row.mine ? 'justify-self-end bg-teal-soft' : 'justify-self-start bg-well'}`}>
                  <p className="text-[12.5px] font-semibold text-muted">{row.from || 'Removed account'}</p>
                  <p className="break-words whitespace-pre-line">{row.body}</p>
                  <p className="mt-1 text-[12px] text-muted">{dateTime(row.created_at)}</p>
                </li>
              ))}
              <li ref={end} aria-hidden />
            </ol>
          )}</Loaded>
        )}
        <form onSubmit={send} noValidate className="grid gap-3 border-t border-line pt-4">
          {!id && topics && <Select label="About" items={topics} {...form.bind('topic')} />}
          <Textarea label={id ? 'Reply' : 'Message'} required rows={3} maxLength={2000} hint={data?.status === 'closed' ? 'Sending a message opens this conversation again.' : undefined} {...form.bind('message')} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{data && actions?.(data, state.setData)}</span>
            <Button type="submit" icon={Send} loading={form.saving}>Send</Button>
          </div>
        </form>
      </div>
    </SidePanel>
  )
}

/** Short list of conversations for an order page. */
export function ThreadList({ items, onOpen, empty }) {
  if (!items.length) return <p className="text-muted">{empty}</p>
  return (
    <ul className="grid gap-2">
      {items.map((row) => (
        <li key={row.id}>
          <button type="button" onClick={() => onOpen(row)} className="flex w-full items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left transition-colors hover:border-teal">
            <MessagesSquare size={16} className="flex-none text-teal" aria-hidden />
            <span className="min-w-0 flex-1"><b className="block truncate">{row.party || humanize(row.topic)}</b><span className="block text-[12.5px] text-muted">{row.party && `${humanize(row.topic)} · `}{dateTime(row.last_message_at)}</span></span>
            {row.status === 'closed' ? <Badge>Closed</Badge> : (row.waiting_on === 'admin' || row.needs_reply) && <Badge tone="warn">Reply needed</Badge>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function NoMessages({ body }) {
  return <EmptyState icon={MessagesSquare} title="No messages" body={body} />
}
