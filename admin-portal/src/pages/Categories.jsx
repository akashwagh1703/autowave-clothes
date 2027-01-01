import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FolderTree, Pencil, Plus, Shirt, Trash2 } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ActionMenu, Button, PageHeader, SidePanel, Thumb } from '@ui/ui.jsx'
import { ImageUpload, Input, Select, Textarea, Toggle } from '@ui/form.jsx'
import { options } from '@ui/lib.js'
import { useAction, useFetch, useForm, useList } from '@ui/hooks.js'
import { useFeedback } from '@ui/context.js'
import api from '../api.js'

const BLANK = { name: '', audience: 'women', parent_id: '', description: '', image_media_id: null, image_url: '', sort_order: 0, is_active: true }

function CategoryForm({ record, parents, onClose, onSaved }) {
  const form = useForm(record.id ? { ...record, parent_id: record.parent_id || '' } : BLANK)
  const { toast } = useFeedback()
  const { values } = form
  const save = form.submit(async (data) => {
    const body = { name: data.name, audience: data.audience, parent_id: data.parent_id || null, description: data.description, image_media_id: data.image_media_id, sort_order: data.sort_order, is_active: data.is_active }
    const response = record.id ? await api.put(`/admin/categories/${record.id}`, body) : await api.post('/admin/categories', body)
    toast(response.data.message)
    onSaved()
  }, (data) => ({ name: data.name.trim().length >= 2 ? '' : 'Enter a category name.' }))

  return (
    <SidePanel open onClose={onClose} title={record.id ? 'Edit category' : 'Add category'} width={460} locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={form.saving}>{record.id ? 'Save changes' : 'Add category'}</Button></>}>
      <div className="grid gap-4">
        <Input label="Name" required maxLength={120} {...form.bind('name')} />
        <Select label="Audience" required items={options(['women', 'girls', 'kids'])} {...form.bind('audience')} onChange={(event) => { form.set('audience', event.target.value); form.set('parent_id', '') }} />
        <Select label="Inside" placeholder="None: this is a main category" disabled={record.children_count > 0} hint={record.children_count > 0 ? 'This category has sub-categories, so it stays a main category.' : undefined} items={parents.filter((row) => !row.parent_id && row.audience === values.audience && row.id !== record.id).map((row) => ({ value: row.id, label: row.name }))} {...form.bind('parent_id')} />
        <Textarea label="Description" maxLength={500} {...form.bind('description')} />
        <ImageUpload api={api} label="Image" collection="categories" hint="Shown on the homepage for main categories. Portrait photos work best." error={form.errors.image_media_id} value={values.image_url} onChange={(asset) => { form.set('image_media_id', asset.id); form.set('image_url', asset.url) }} onRemove={() => { form.set('image_media_id', null); form.set('image_url', '') }} />
        <Input label="Position" type="number" min="0" hint="Lower numbers come first" {...form.bind('sort_order')} />
        <Toggle label="Show in the store" {...form.toggle('is_active')} />
      </div>
    </SidePanel>
  )
}

export default function Categories() {
  const navigate = useNavigate()
  const list = useList(api, '/admin/categories')
  const lookups = useFetch(api, '/admin/lookups')
  const [editing, setEditing] = useState(null)
  const { run } = useAction()
  const { confirm } = useFeedback()

  async function remove(row) {
    if (!(await confirm({ title: `Delete ${row.name}?`, body: 'This cannot be undone.', action: 'Delete', danger: true }))) return
    if (await run('delete', () => api.delete(`/admin/categories/${row.id}`))) { list.reload(); lookups.reload() }
  }
  async function toggle(row, active) {
    if (await run('toggle', () => api.put(`/admin/categories/${row.id}`, { is_active: active }), active ? `${row.name} is visible` : `${row.name} is hidden`)) list.reload()
  }

  return (
    <>
      <PageHeader title="Categories" subtitle="How products are grouped in the store menu"><Button icon={Plus} onClick={() => setEditing({})}>Add category</Button></PageHeader>
      <div className="panel">
        <FilterBar list={list} placeholder="Category name" filters={[
          { key: 'audience', label: 'Audience', items: options(['women', 'girls', 'kids']) },
          { key: 'active', label: 'Visibility', items: [{ value: '1', label: 'Visible' }, { value: '0', label: 'Hidden' }] },
        ]} />
        <DataTable
          list={list}
          onRowClick={setEditing}
          empty={{ icon: FolderTree, title: 'No categories yet', body: 'Products need a category before they can be added.', children: <Button icon={Plus} onClick={() => setEditing({})}>Add category</Button> }}
          columns={[
            { key: 'name', label: 'Category', sort: 'name', render: (row) => <span className="flex items-center gap-3"><Thumb src={row.image_url} /><span><b className="block text-teal-dark">{row.name}</b><span className="text-[12.5px] text-muted">{row.parent_name ? `Inside ${row.parent_name}` : 'Main category'}</span></span></span> },
            { key: 'audience', label: 'Audience', render: (row) => <span className="capitalize">{row.audience}</span> },
            { key: 'products_count', label: 'Products', sort: 'products_count', align: 'right' },
            { key: 'sort_order', label: 'Position', sort: 'sort_order', align: 'right' },
            { key: 'is_active', label: 'Visible', render: (row) => <Toggle compact label={`Show ${row.name} in the store`} checked={row.is_active} onChange={(checked) => toggle(row, checked)} /> },
          ]}
          actions={(row) => <ActionMenu label={`Actions for ${row.name}`} items={[
            { icon: Pencil, label: 'Edit', onClick: () => setEditing(row) },
            { icon: Shirt, label: 'View products', onClick: () => navigate(`/products?category_id=${row.id}`) },
            { icon: Trash2, label: 'Delete', danger: true, onClick: () => remove(row) },
          ]} />}
        />
      </div>
      {editing && <CategoryForm record={editing} parents={lookups.data?.categories || []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); lookups.reload() }} />}
    </>
  )
}
