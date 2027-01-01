import { useState } from 'react'
import { Wallet } from 'lucide-react'
import { DataTable, FilterBar } from '@ui/DataTable.jsx'
import { Details, Loaded, PageHeader, SidePanel, Status } from '@ui/ui.jsx'
import { date, dateTime, money, options, plural } from '@ui/lib.js'
import { useFetch, useList } from '@ui/hooks.js'
import api from '../api.js'

function DetailPanel({ id, onClose }) {
  const state = useFetch(api, `/vendor/settlements/${id}`)
  return (
    <SidePanel open onClose={onClose} title={state.data?.settlement_number || 'Settlement'} subtitle={state.data && <Status value={state.data.status} />}>
      <Loaded state={state}>{(data) => (
        <div className="grid gap-5">
          <Details items={[['Period', `${date(data.period_start)} – ${date(data.period_end)}`], ['Paid on', data.paid_at && dateTime(data.paid_at)], ['Orders', money(data.gross_amount)], ['Adjustment', money(data.adjustment_amount)], ['You receive', <b key="net" className="text-[17px]">{money(data.net_amount)}</b>]]} />
          <ul className="divide-y divide-line rounded-lg border border-line">
            {data.items.map((row) => <li key={row.id} className="flex justify-between gap-3 px-3 py-2.5"><span><b className="block">{row.supplier_order_number}</b><span className="text-[12.5px] text-muted">Delivered {date(row.delivered_at)}</span></span><b className="tabular">{money(row.amount)}</b></li>)}
          </ul>
        </div>
      )}</Loaded>
    </SidePanel>
  )
}

export default function Settlements() {
  const list = useList(api, '/vendor/settlements')
  const [selected, setSelected] = useState(null)
  return (
    <>
      <PageHeader title="Settlements" subtitle="Payments from AutoWave Clothes for delivered orders" />
      <div className="panel">
        <FilterBar list={list} placeholder="Settlement number" filters={[{ key: 'status', label: 'Status', items: options(['pending', 'paid', 'cancelled']) }, { type: 'dates' }]} />
        <DataTable
          list={list}
          onRowClick={(row) => setSelected(row.id)}
          empty={{ icon: Wallet, title: 'No settlements yet', body: 'AutoWave Clothes creates one after your orders are delivered.' }}
          columns={[
            { key: 'settlement_number', label: 'Settlement', render: (row) => <><b className="text-teal-dark">{row.settlement_number}</b><span className="block text-[12.5px] text-muted">{plural(row.items_count, 'order')}</span></> },
            { key: 'period', label: 'Period', render: (row) => `${date(row.period_start)} – ${date(row.period_end)}` },
            { key: 'net_amount', label: 'Amount', sort: 'net_amount', align: 'right', render: (row) => <b>{money(row.net_amount)}</b> },
            { key: 'created_at', label: 'Created', sort: 'created_at', render: (row) => date(row.created_at) },
            { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> },
          ]}
        />
      </div>
      {selected && <DetailPanel id={selected} onClose={() => setSelected(null)} />}
    </>
  )
}
