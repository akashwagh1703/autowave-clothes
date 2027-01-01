import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Lock, Pencil, Plus, ShieldCheck, Trash2, UserCog } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { ActionMenu, Badge, Button, Loaded, PageHeader, SidePanel, Status, Tabs } from '@ui/ui.jsx'
import { Input, Select, Toggle } from '@ui/form.jsx'
import { dateTime, options } from '@ui/lib.js'
import { useAction, useFetch, useForm, useList } from '@ui/hooks.js'
import { useFeedback, useSession } from '@ui/context.js'
import api from '../api.js'

const ACCESS = {
  'dashboard.view': ['Dashboard', 'Sales totals and what needs attention'],
  'reports.view': ['Reports', 'Sales, product and vendor reports'],
  'orders.manage': ['Orders and customers', 'Orders, cancellations, refunds, returns and customers'],
  'catalogue.manage': ['Catalogue', 'Products, categories, coupons and reviews'],
  'vendors.manage': ['Vendors', 'Vendor accounts, stock, costs and settlements'],
  'settings.manage': ['Store settings', 'Contact, shipping, homepage, payments, login and search listings'],
  'users.manage': ['Team', 'Team members, roles and the activity log'],
}

function UserForm({ record, roles, onClose, onSaved }) {
  const { user: me } = useSession()
  const form = useForm({ name: record.name || '', email: record.email || '', password: '', role_id: record.role_id || '', status: record.status || 'active' })
  const { toast } = useFeedback()
  const save = form.submit(async (values) => {
    const body = { ...values, password: values.password || null }
    const response = record.id ? await api.put(`/admin/users/${record.id}`, body) : await api.post('/admin/users', body)
    toast(response.data.message)
    onSaved()
  }, (values) => ({
    name: values.name.trim().length >= 2 ? '' : 'Enter a name.',
    email: /^\S+@\S+\.\S+$/.test(values.email) ? '' : 'Enter a valid email.',
    role_id: values.role_id ? '' : 'Choose a role.',
    password: (record.id && !values.password) || values.password.length >= 8 ? '' : 'Use at least 8 characters.',
  }))
  return (
    <SidePanel open onClose={onClose} title={record.id ? record.name : 'Add team member'} width={440} locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={form.saving}>{record.id ? 'Save changes' : 'Add member'}</Button></>}>
      <div className="grid gap-4">
        <Input label="Name" required {...form.bind('name')} />
        <Input label="Email" required type="email" hint="Used to sign in" {...form.bind('email')} />
        <Select label="Role" required placeholder="Choose a role" items={roles.filter((role) => !role.locked || me.isSuper).map((role) => ({ value: role.id, label: role.name }))} {...form.bind('role_id')} />
        <Input label={record.id ? 'New password' : 'Password'} required={!record.id} type="password" autoComplete="new-password" hint={record.id ? 'Leave empty to keep the current one' : 'At least 8 characters'} {...form.bind('password')} />
        {record.id && <Toggle label="Can sign in" hint="Turning this off signs them out at once" checked={form.values.status === 'active'} onChange={(on) => form.set('status', on ? 'active' : 'inactive')} />}
      </div>
    </SidePanel>
  )
}

function RoleForm({ record, permissions, onClose, onSaved }) {
  const { can } = useSession()
  const form = useForm({ name: record.name || '', description: record.description || '', permissions: record.permissions || [] })
  const { toast } = useFeedback()
  const save = form.submit(async (values) => {
    const response = record.id ? await api.put(`/admin/roles/${record.id}`, values) : await api.post('/admin/roles', values)
    toast(response.data.message)
    onSaved()
  }, (values) => ({ name: values.name.trim().length >= 2 ? '' : 'Enter a role name.', permissions: values.permissions.length ? '' : 'Choose at least one area.' }))
  return (
    <SidePanel open onClose={onClose} title={record.id ? `Edit ${record.name}` : 'Add role'} width={460} locked={form.saving} onSubmit={save} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={form.saving}>{record.id ? 'Save changes' : 'Add role'}</Button></>}>
      <div className="grid gap-4">
        <Input label="Role name" required maxLength={60} placeholder="Order manager" {...form.bind('name')} />
        <Input label="Description" maxLength={200} {...form.bind('description')} />
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold">What this role can open</legend>
          <div className="divide-y divide-line rounded-lg border border-line px-3">
            {permissions.map(({ slug, name }) => (
              <Toggle key={slug} label={ACCESS[slug]?.[0] || name} hint={ACCESS[slug]?.[1]} disabled={!can(slug)} checked={form.values.permissions.includes(slug)} onChange={(on) => form.set('permissions', (current) => (on ? [...current, slug] : current.filter((item) => item !== slug)))} />
            ))}
          </div>
          {form.errors.permissions && <p role="alert" className="mt-1 text-[12.5px] font-medium text-danger">{form.errors.permissions}</p>}
        </fieldset>
      </div>
    </SidePanel>
  )
}

function Members({ roles, onAdd, editing, setEditing, onRolesChanged }) {
  const list = useList(api, '/admin/users')
  const { user: me } = useSession()
  return (
    <>
      <FilterBar list={{ ...list, clear: () => list.clear(['tab']) }} placeholder="Name or email" filters={[{ key: 'role_id', label: 'Role', items: roles.map((role) => ({ value: role.id, label: role.name })) }, { key: 'status', label: 'Status', items: options(['active', 'inactive']) }]} />
      <DataTable
        list={list}
        empty={{ icon: UserCog, title: 'No team members', children: <Button icon={Plus} onClick={onAdd}>Add member</Button> }}
        columns={[
          { key: 'name', label: 'Name', sort: 'name', render: (row) => <><b>{row.name}</b>{row.id === me.id && <span className="text-muted"> (you)</span>}<span className="block text-[12.5px] text-muted">{row.email}</span></> },
          { key: 'role', label: 'Role', render: (row) => <Badge tone={row.is_super ? 'teal' : 'plain'}>{row.role || 'No role'}</Badge> },
          { key: 'last_login_at', label: 'Last sign-in', sort: 'last_login_at', render: (row) => dateTime(row.last_login_at) },
          { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> },
        ]}
        actions={(row) => row.id !== me.id && <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing({ user: row })}>Edit</Button>}
      />
      {editing?.user && <UserForm record={editing.user} roles={roles} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); onRolesChanged() }} />}
    </>
  )
}

export default function Team() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'roles' ? 'roles' : 'members'
  const state = useFetch(api, '/admin/roles')
  const [editing, setEditing] = useState(null)
  const { run } = useAction()
  const { confirm } = useFeedback()

  async function remove(role) {
    if (!(await confirm({ title: `Delete ${role.name}?`, body: 'This cannot be undone.', action: 'Delete role', danger: true }))) return
    if (await run('delete', () => api.delete(`/admin/roles/${role.id}`))) state.reload()
  }

  return (
    <>
      <PageHeader title="Team and roles" subtitle="Who can sign in here, and what they can open">
        <Button icon={Plus} onClick={() => setEditing(tab === 'roles' ? { role: {} } : { user: {} })}>{tab === 'roles' ? 'Add role' : 'Add member'}</Button>
      </PageHeader>
      <Loaded state={state}>{({ roles, permissions }) => (
        <div className="panel">
          <Tabs label="Team" value={tab} onChange={(value) => setParams(value === 'roles' ? { tab: 'roles' } : {})} items={[{ value: 'members', label: 'Members' }, { value: 'roles', label: 'Roles' }]} />
          {tab === 'members' ? <Members roles={roles} editing={editing} setEditing={setEditing} onAdd={() => setEditing({ user: {} })} onRolesChanged={state.reload} /> : (
            <ul className="divide-y divide-line">
              {roles.map((role) => (
                <li key={role.id} className="flex items-start gap-3 p-4">
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-teal-soft text-teal">{role.locked ? <Lock size={18} /> : <ShieldCheck size={18} />}</span>
                  <div className="min-w-0 flex-1">
                    <p><b>{role.name}</b> <span className="text-muted">· {role.users_count} {role.users_count === 1 ? 'member' : 'members'}</span></p>
                    {role.description && <p className="text-muted">{role.description}</p>}
                    <p className="mt-2 flex flex-wrap gap-1.5">{role.locked ? <Badge tone="teal">Full access</Badge> : role.permissions.map((slug) => <Badge key={slug}>{ACCESS[slug]?.[0] || slug}</Badge>)}</p>
                  </div>
                  {!role.locked && <ActionMenu label={`Actions for ${role.name}`} items={[{ icon: Pencil, label: 'Edit', onClick: () => setEditing({ role }) }, role.users_count === 0 && { icon: Trash2, label: 'Delete', danger: true, onClick: () => remove(role) }]} />}
                </li>
              ))}
            </ul>
          )}
          {editing?.role && <RoleForm record={editing.role} permissions={permissions} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload() }} />}
        </div>
      )}</Loaded>
    </>
  )
}
