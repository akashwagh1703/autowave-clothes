import { Link } from 'react-router-dom'
import { Boxes, Clock, Inbox, PackageCheck, Shirt, Truck, Wallet } from 'lucide-react'
import { Badge, EmptyState, Loaded, PageHeader, Panel, Stat, Status } from '@ui/ui.jsx'
import { dateTime, money, number, vendorOrderLabel } from '@ui/lib.js'
import { useFetch } from '@ui/hooks.js'
import { useSession } from '@ui/context.js'
import api from '../api.js'

export default function Dashboard() {
  const state = useFetch(api, '/vendor/dashboard')
  const { user } = useSession()
  return (
    <>
      <PageHeader title={user.title || `Welcome, ${user.name}`} subtitle="Today's work, most urgent first" />
      <Loaded state={state}>{({ counts, todo, ...amounts }) => (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Stat icon={Inbox} label="New orders" value={number(counts.new)} note="Approve or reject them" tone={counts.new ? 'warn' : 'teal'} to="/orders?group=new" />
            <Stat icon={Truck} label="In progress" value={number(counts.progress)} note={counts.waiting ? `${number(counts.waiting)} waiting for AutoWave` : `${number(counts.ready_to_dispatch)} ready to dispatch`} tone="info" to="/orders?group=progress" />
            <Stat icon={Clock} label="Overdue" value={number(counts.overdue)} note={counts.overdue ? 'Dispatch these first' : 'You are on time'} tone={counts.overdue ? 'bad' : 'good'} to="/orders?due=overdue" />
            <Stat icon={Boxes} label="Low stock" value={number(counts.low_stock)} note="Sizes with 5 or fewer" tone={counts.low_stock ? 'warn' : 'good'} to="/stock?stock=low" />
            <Stat icon={Shirt} label="Products waiting" value={number(counts.products_pending || 0)} note={counts.products_rejected ? `${number(counts.products_rejected)} need changes` : 'Sent for AutoWave approval'} tone={counts.products_rejected ? 'bad' : counts.products_pending ? 'warn' : 'good'} to={counts.products_rejected ? '/submissions?status=rejected' : '/submissions'} />
            <Stat icon={Boxes} label="Available to supply" value={number(counts.product_offers || 0)} note="Accept products AutoWave added" tone={counts.product_offers ? 'warn' : 'good'} to="/offers?status=offered" />
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[1.8fr_1fr]">
            <Panel title="Orders to work on" flush action={<Link to="/orders" className="btn btn-ghost btn-sm">All orders</Link>}>
              {todo.length === 0 ? <EmptyState icon={PackageCheck} title="All caught up" body="New orders appear here when AutoWave sends them to you." /> : (
                <ul className="divide-y divide-line">
                  {todo.map((order) => (
                    <li key={order.id}>
                      <Link to={`/orders/${order.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3 transition-colors hover:bg-well">
                        <span className="min-w-0 flex-1 basis-56"><b className="block">{order.supplier_order_number}</b><span className="block truncate text-[13px] text-muted">{order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}</span></span>
                        <span className={`text-[13px] ${order.overdue ? 'font-semibold text-danger' : 'text-muted'}`}>{order.dispatch_due_at ? `${order.overdue ? 'Was due' : 'Due'} ${dateTime(order.dispatch_due_at)}` : 'Needs your answer'}</span>
                        <Status value={order.status} label={vendorOrderLabel(order.status, 'vendor')} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Your payments" action={<Link to="/settlements" className="btn btn-ghost btn-sm">Settlements</Link>}>
              <dl className="grid gap-4">
                <div><dt className="text-[13px] text-muted">Delivered, not settled yet</dt><dd className="tabular text-[22px] font-bold">{money(amounts.unsettled_amount)}</dd></div>
                <div className="flex items-center justify-between border-t border-line pt-3"><dt className="flex items-center gap-2"><Wallet size={16} className="text-muted" />Settlement pending</dt><dd className="tabular"><Badge tone="warn">{money(amounts.pending_amount)}</Badge></dd></div>
                <div className="flex items-center justify-between border-t border-line pt-3"><dt className="flex items-center gap-2"><PackageCheck size={16} className="text-muted" />Paid so far</dt><dd className="tabular"><Badge tone="good">{money(amounts.paid_amount)}</Badge></dd></div>
              </dl>
            </Panel>
          </div>
        </div>
      )}</Loaded>
    </>
  )
}
