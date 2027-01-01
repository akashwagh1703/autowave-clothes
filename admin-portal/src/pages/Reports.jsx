import { useSearchParams } from 'react-router-dom'
import { Download, IndianRupee, ReceiptText, ShoppingBag, UserPlus } from 'lucide-react'
import { RankedBars, SalesChart } from '@ui/Chart.jsx'
import { DateRange } from '@ui/DataTable.jsx'
import { Button, EmptyState, Loaded, PageHeader, Panel, Stat, Status } from '@ui/ui.jsx'
import { date, day, download, money, number } from '@ui/lib.js'
import { useAction, useFetch } from '@ui/hooks.js'
import api from '../api.js'
import { change } from './Dashboard.jsx'

function Counts({ title, rows }) {
  const entries = Object.entries(rows)
  return (
    <Panel title={title}>
      {entries.length === 0 ? <p className="text-muted">None in this period</p> : (
        <ul className="grid gap-2.5">{entries.map(([status, total]) => <li key={status} className="flex justify-between"><Status value={status} /><b className="tabular">{number(total)}</b></li>)}</ul>
      )}
    </Panel>
  )
}

const hours = (value) => (value === null || value === undefined ? '—' : ` h`)

export default function Reports() {
  const [params, setParams] = useSearchParams()
  const from = params.get('from') || day(-29)
  const to = params.get('to') || day()
  const state = useFetch(api, '/admin/reports', { from, to })
  const { busy, run } = useAction()
  const save = (type) => run(type, () => download(api, `/admin/reports/export/${type}`, { from, to }, `${type}-${from}-to-${to}.csv`), 'Report downloaded')
  const exportButton = (type) => <Button variant="ghost" size="sm" icon={Download} loading={busy === type} onClick={() => save(type)}>CSV</Button>

  return (
    <>
      <PageHeader title="Reports" subtitle={`${date(from)} to ${date(to)}, Indian time`}>
        <DateRange from={from} to={to} allowEmpty={false} onChange={(range) => range.from && range.to && setParams(range)} />
      </PageHeader>
      <Loaded state={state}>{(data) => (
        <div className={`grid gap-4 transition-opacity ${state.loading ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Stat icon={IndianRupee} label="Sales" value={money(data.sales.revenue)} note={change(data.sales.revenue, data.previous.revenue)} />
            <Stat icon={ReceiptText} label="After refunds" value={money(data.sales.net)} note={`${money(data.sales.refunded)} refunded`} tone="warn" />
            <Stat icon={ShoppingBag} label="Paid orders" value={number(data.sales.orders)} note={`Average ${money(data.sales.average)}`} tone="info" />
            <Stat icon={UserPlus} label="New customers" value={number(data.new_customers)} />
          </div>
          <Panel title="Daily sales" action={exportButton('sales')}><SalesChart series={data.series} /></Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Top products by pieces sold" action={exportButton('products')}>
              {data.top_products.length ? <RankedBars rows={data.top_products.map((row) => ({ key: row.id, label: row.name, value: row.pieces, note: money(row.revenue) }))} /> : <EmptyState title="No sales in this period" />}
            </Panel>
            <Panel title="Sales by category">
              {data.categories.length ? <RankedBars format={money} rows={data.categories.map((row) => ({ key: row.name, label: row.name, value: row.revenue, note: `${number(row.pieces)} pcs` }))} /> : <EmptyState title="No sales in this period" />}
            </Panel>
          </div>
          <Panel title="Vendor performance" flush action={exportButton('vendors')}>
            {data.vendors.length === 0 ? <EmptyState title="No vendor orders in this period" /> : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead><tr><th>Vendor</th>{['Orders', 'Delivered', 'Rejected', 'Late', 'Time to answer', 'Time to dispatch', 'Delivered value'].map((label) => <th key={label} style={{ textAlign: 'right' }}>{label}</th>)}</tr></thead>
                  <tbody>{data.vendors.map((row) => (
                    <tr key={row.id}><td className="font-semibold">{row.business_name}</td>{[number(row.orders), number(row.delivered), number(row.rejected), number(row.late), hours(row.answer_hours), hours(row.dispatch_hours), money(row.value)].map((value, index) => <td key={index} className="tabular text-right">{value}</td>)}</tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Panel>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Counts title="Orders by status" rows={data.order_status} />
            <Counts title="Returns by status" rows={data.returns} />
            <Counts title="Settlements" rows={Object.fromEntries(data.settlements.map((row) => [row.status, row.total]))} />
            <Panel title="Stock right now">
              <ul className="grid gap-2.5">
                <li className="flex justify-between"><span className="text-muted">On hand</span><b className="tabular">{number(data.inventory.on_hand)}</b></li>
                <li className="flex justify-between"><span className="text-muted">Reserved for orders</span><b className="tabular">{number(data.inventory.reserved)}</b></li>
                <li className="flex justify-between"><span className="text-muted">Free to sell</span><b className="tabular">{number(data.inventory.on_hand - data.inventory.reserved)}</b></li>
              </ul>
            </Panel>
          </div>
        </div>
      )}</Loaded>
    </>
  )
}
