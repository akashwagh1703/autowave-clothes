import { Link } from 'react-router-dom'
import { AlertTriangle, Clock, IndianRupee, PackageCheck, RotateCcw, Shirt, ShoppingBag, Star, TrendingUp, Wallet } from 'lucide-react'
import { RankedBars, SalesChart } from '@ui/Chart.jsx'
import { Badge, EmptyState, Loaded, PageHeader, Panel, Stat, Status } from '@ui/ui.jsx'
import { dateTime, money, number, plural } from '@ui/lib.js'
import { useFetch } from '@ui/hooks.js'
import { useSession } from '@ui/context.js'
import api from '../api.js'

export function change(current, previous) {
  const before = Number(previous)
  if (!before) return Number(current) ? 'No sales in the period before' : 'No change'
  const percent = Math.round(((Number(current) - before) / before) * 100)
  if (percent === 0) return 'Same as the period before'
  return `${Math.abs(percent)}% ${percent > 0 ? 'up' : 'down'} on the period before`
}

export default function Dashboard() {
  const state = useFetch(api, '/admin/dashboard')
  const { user, can } = useSession()

  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(' ')[0]}`} subtitle="What needs you today, and how the last 14 days went" />
      <Loaded state={state}>{(data) => {
        const { counts } = data
        const tasks = [
          { show: can('orders.manage'), count: counts.orders_pending_review, icon: ShoppingBag, tone: 'warn', label: 'New orders to review', to: '/orders?stage=pending_review' },
          { show: can('orders.manage'), count: counts.orders_action_required, icon: AlertTriangle, tone: 'bad', label: 'Orders need another vendor', to: '/orders?stage=action_required' },
          { show: can('orders.manage'), count: counts.orders_approval_pending, icon: PackageCheck, tone: 'warn', label: 'Waiting for your final approval', to: '/orders?stage=approval_pending' },
          { show: can('orders.manage'), count: counts.orders_dispatch_pending, icon: PackageCheck, tone: 'warn', label: 'Dispatches to check', to: '/orders?stage=dispatch_pending' },
          { show: can('orders.manage'), count: counts.cancellations_pending, icon: Clock, tone: 'bad', label: 'Cancellation requests', to: '/messages?topic=cancellation&status=open' },
          { show: can('orders.manage'), count: counts.messages_waiting, icon: Clock, tone: 'info', label: 'Messages to answer', to: '/messages?waiting_on=admin' },
          { show: can('orders.manage'), count: counts.dispatch_overdue, icon: Clock, tone: 'bad', label: 'Vendor dispatches overdue', to: '/orders?stage=in_fulfilment' },
          { show: can('orders.manage'), count: counts.orders_vendor_pending, icon: Clock, tone: 'info', label: 'Waiting for a vendor to answer', to: '/orders?stage=vendor_pending' },
          { show: can('orders.manage'), count: counts.returns_pending, icon: RotateCcw, tone: 'warn', label: 'Returns to handle', to: '/returns' },
          { show: can('catalogue.manage'), count: counts.products_pending, icon: Shirt, tone: 'warn', label: 'Vendor products to approve', to: '/products?status=pending' },
          { show: can('catalogue.manage'), count: counts.product_offers_accepted, icon: Shirt, tone: 'info', label: 'Vendors waiting to be selected', to: '/products?offers=accepted' },
          { show: can('catalogue.manage'), count: counts.reviews_pending, icon: Star, tone: 'info', label: 'Reviews to approve', to: '/reviews?status=pending' },
          { show: can('vendors.manage'), count: counts.settlements_pending, icon: Wallet, tone: 'warn', label: 'Settlements to pay', to: '/settlements?status=pending' },
        ].filter((task) => task.show && task.count > 0)

        return (
          <div className="grid gap-4">
            <Panel title="Needs attention" flush>
              {tasks.length === 0
                ? <p className="flex items-center gap-2.5 px-4 py-4 text-muted"><PackageCheck size={18} className="text-good" />Nothing is waiting for you.</p>
                : (
                  <ul className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
                    {tasks.map((task) => (
                      <li key={task.label}>
                        <Link to={task.to} className="flex h-full items-center gap-3 px-4 py-3.5 transition-colors hover:bg-well">
                          <Badge tone={task.tone}><span className="tabular px-0.5 text-[15px]">{task.count}</span></Badge>
                          <span className="font-medium">{task.label}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
            </Panel>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <Stat icon={IndianRupee} label="Sales today" value={money(data.today.revenue)} note={plural(data.today.orders, 'paid order')} />
              <Stat icon={TrendingUp} label="Sales, 14 days" value={money(data.current.revenue)} note={change(data.current.revenue, data.previous.revenue)} />
              <Stat icon={ShoppingBag} label="Paid orders, 14 days" value={number(data.current.orders)} note={`Average ${money(data.current.average)}`} tone="info" />
              <Stat icon={RotateCcw} label="Refunded, 14 days" value={money(data.current.refunded)} note={`${money(data.current.net)} after refunds`} tone="warn" />
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
              <Panel title="Daily sales"><SalesChart series={data.series} /></Panel>
              <Panel title="Best sellers, 14 days">
                {data.top_products.length
                  ? <RankedBars rows={data.top_products.map((row) => ({ key: row.id, label: row.name, value: row.pieces, note: money(row.revenue) }))} />
                  : <EmptyState title="No sales in this period" />}
              </Panel>
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
              <Panel title="Latest orders" flush action={can('orders.manage') && <Link to="/orders" className="btn btn-ghost btn-sm">All orders</Link>}>
                {data.recent_orders.length === 0 ? <EmptyState title="No orders yet" /> : (
                  <ul className="divide-y divide-line">
                    {data.recent_orders.map((order) => (
                      <li key={order.id}>
                        <Link to={`/orders/${order.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-well">
                          <span className="min-w-0 flex-1"><b className="block">{order.order_number}</b><span className="text-[13px] text-muted">{order.customer} · {dateTime(order.created_at)}</span></span>
                          <span className="flex flex-none flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-4"><b className="tabular sm:w-24 sm:text-right">{money(order.grand_total)}</b><Status value={order.status} /></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="Low stock" flush action={can('vendors.manage') && <Link to="/vendor-products?stock=low" className="btn btn-ghost btn-sm">View all</Link>}>
                {data.low_stock.length === 0 ? <EmptyState icon={PackageCheck} title="Stock levels look fine" /> : (
                  <ul className="divide-y divide-line">
                    {data.low_stock.map((row) => (
                      <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="min-w-0"><b className="block truncate">{row.product}</b><span className="block truncate text-[13px] text-muted">{row.variant} · {row.vendor}</span></span>
                        <Badge tone={row.available > 0 ? 'warn' : 'bad'}>{row.available > 0 ? `${row.available} left` : 'Out'}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </div>
        )
      }}</Loaded>
    </>
  )
}
