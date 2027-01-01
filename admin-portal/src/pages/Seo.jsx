import { useState } from 'react'
import { Globe, Pencil, Plus, Trash2 } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ActionMenu, Badge, Button, PageHeader, SidePanel } from '@ui/ui.jsx'
import { Input, Textarea, Toggle } from '@ui/form.jsx'
import { date } from '@ui/lib.js'
import { useAction, useForm, useList } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const BLANK = { path: '/', meta_title: '', meta_description: '', canonical_url: '', og_image: '', robots_index: true }

function SeoForm({ record, onClose, onSaved }) {
  const form = useForm(record.id ? record : BLANK)
  const { values } = form
  const { toast } = useFeedback()
  const save = form.submit(async (data) => {
    const body = Object.fromEntries(Object.keys(BLANK).map((key) => [key, data[key] === '' ? null : data[key]]))
    const response = record.id ? await api.put(`/admin/seo/${record.id}`, body) : await api.post('/admin/seo', body)
    toast(response.data.message)
    onSaved()
  }, (data) => ({ path: data.path?.startsWith('/') ? '' : 'Start the path with /, for example /women.', meta_title: data.meta_title.trim() ? '' : 'Enter a title.' }))
  return (
    <SidePanel open onClose={onClose} title={record.id ? 'Edit search listing' : 'Add search listing'} locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={form.saving}>{record.id ? 'Save changes' : 'Add listing'}</Button></>}>
      <div className="grid gap-4">
        <Input label="Page path" required placeholder="/women" hint="The part after the website name. Use / for the homepage." {...form.bind('path')} />
        <Input label="Title" required maxLength={120} hint={`${values.meta_title.length} characters. About 60 fit in search results.`} {...form.bind('meta_title')} />
        <Textarea label="Description" maxLength={320} hint={`${(values.meta_description || '').length} characters. About 155 fit in search results.`} {...form.bind('meta_description')} />
        <div className="rounded-lg border border-line px-4 py-3" aria-label="Search result preview">
          <p className="text-[12.5px] text-muted">autowaveclothes{values.path}</p>
          <p className="truncate text-[17px] text-info">{values.meta_title || 'Page title'}</p>
          <p className="line-clamp-2 text-[13px] text-muted">{values.meta_description || 'Page description'}</p>
        </div>
        <Input label="Preferred address" type="url" placeholder="https://" hint="Only needed when the same content is on two pages" {...form.bind('canonical_url')} />
        <Input label="Sharing image" type="url" placeholder="https://" hint="Shown when the page is shared" {...form.bind('og_image')} />
        <Toggle label="Show in search engines" {...form.toggle('robots_index')} />
      </div>
    </SidePanel>
  )
}

export default function Seo() {
  const list = useList(api, '/admin/seo')
  const [editing, setEditing] = useState(null)
  const { run } = useAction()
  const { confirm } = useFeedback()
  async function remove(row) {
    if (!(await confirm({ title: `Delete the listing for ${row.path}?`, body: 'The page goes back to its standard title and description.', action: 'Delete', danger: true }))) return
    if (await run('delete', () => api.delete(`/admin/seo/${row.id}`))) list.reload()
  }
  return (
    <>
      <PageHeader title="Search listings" subtitle="How store pages look in Google. Product listings are edited on each product."><Button icon={Plus} onClick={() => setEditing({})}>Add listing</Button></PageHeader>
      <div className="panel">
        <FilterBar list={list} placeholder="Path or title" filters={[{ key: 'index', label: 'Search engines', items: [{ value: '1', label: 'Shown' }, { value: '0', label: 'Hidden' }] }]} />
        <DataTable
          list={list}
          onRowClick={setEditing}
          empty={{ icon: Globe, title: 'No custom listings', body: 'Store pages use their standard titles until you add one.', children: <Button icon={Plus} onClick={() => setEditing({})}>Add listing</Button> }}
          columns={[
            { key: 'path', label: 'Page', sort: 'path', render: (row) => <b className="text-teal-dark">{row.path || '—'}</b> },
            { key: 'meta_title', label: 'Title and description', render: (row) => <div className="max-w-xl">{row.meta_title}<span className="block truncate text-[12.5px] text-muted">{row.meta_description}</span></div> },
            { key: 'robots_index', label: 'Search engines', render: (row) => <Badge tone={row.robots_index ? 'good' : 'plain'}>{row.robots_index ? 'Shown' : 'Hidden'}</Badge> },
            { key: 'updated_at', label: 'Updated', sort: 'updated_at', render: (row) => date(row.updated_at) },
          ]}
          actions={(row) => <ActionMenu label={`Actions for ${row.path}`} items={[{ icon: Pencil, label: 'Edit', onClick: () => setEditing(row) }, { icon: Trash2, label: 'Delete', danger: true, onClick: () => remove(row) }]} />}
        />
      </div>
      {editing && <SeoForm record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
