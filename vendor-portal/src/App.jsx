import { lazy, useEffect, useState } from 'react'
import { Navigate, Outlet, Route } from 'react-router-dom'
import { Boxes, ClipboardList, FileText, LayoutDashboard, MessagesSquare, Shirt, ShoppingBag, UserRound, Wallet } from 'lucide-react'
import { Portal } from '@ui/Shell.jsx'
import { EmptyState, ErrorState, PageSkeleton } from '@ui/ui.jsx'
import api from './api.js'

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Orders = lazy(() => import('./pages/Orders.jsx'))
const OrderDetail = lazy(() => import('./pages/OrderDetail.jsx'))
const Messages = lazy(() => import('./pages/Messages.jsx'))
const Stock = lazy(() => import('./pages/Stock.jsx'))
const Offers = lazy(() => import('./pages/Offers.jsx'))
const OfferDetail = lazy(() => import('./pages/OfferDetail.jsx'))
const Submissions = lazy(() => import('./pages/Submissions.jsx'))
const SubmissionEditor = lazy(() => import('./pages/SubmissionEditor.jsx'))
const Settlements = lazy(() => import('./pages/Settlements.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const Agreement = lazy(() => import('./pages/Agreement.jsx'))

function AgreementGate() {
  const [state, setState] = useState({ loading: true, accepted: false, error: '' })
  useEffect(() => {
    let current = true
    api.get('/vendor/profile')
      .then((response) => { if (current) setState({ loading: false, accepted: Boolean(response.data.data.agreement_accepted), error: '' }) })
      .catch((error) => { if (current) setState({ loading: false, accepted: false, error: error.response?.data?.message || 'Unable to check vendor terms.' }) })
    return () => { current = false }
  }, [])
  if (state.loading) return <PageSkeleton />
  if (state.error) return <div className="panel"><ErrorState message={state.error} onRetry={() => window.location.reload()} /></div>
  if (!state.accepted) return <Navigate to="/agreement" replace />
  return <Outlet />
}

const CONFIG = {
  name: 'Vendor portal',
  dark: false,
  loginPath: '/auth/vendor/login',
  countersPath: '/vendor/counters',
  headline: 'Your orders, stock and payments.',
  intro: 'Review new orders, dispatch them on time and follow your settlements with AutoWave Clothes.',
  loginNote: 'Need an account? Ask your AutoWave Clothes contact.',
  menu: [
    { label: 'Work', items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/orders', label: 'Orders', icon: ShoppingBag, counter: 'new' },
      { to: '/messages', label: 'Messages', icon: MessagesSquare, counter: 'messages' },
      { to: '/submissions', label: 'Add products', icon: Shirt, counter: 'products_rejected' },
      { to: '/offers', label: 'Available products', icon: ClipboardList, counter: 'product_offers' },
      { to: '/stock', label: 'Products and stock', icon: Boxes, counter: 'low_stock' },
    ] },
    { label: 'Account', items: [
      { to: '/settlements', label: 'Settlements', icon: Wallet },
      { to: '/agreement', label: 'Vendor terms', icon: FileText },
      { to: '/profile', label: 'Profile and support', icon: UserRound },
    ] },
  ],
  readUser: ({ user, vendor }) => ({ ...user, title: vendor?.business_name, image: vendor?.logo_url }),
  notificationLink: ({ payload }) => {
    if (payload?.conversation_id) return `/messages/${payload.conversation_id}`
    if (payload?.supplier_order_id) return `/orders/${payload.supplier_order_id}`
    if (payload?.supplier_order_number) return `/orders?q=${payload.supplier_order_number}`
    if (payload?.settlement_number) return `/settlements?q=${payload.settlement_number}`
    if (payload?.product_offer_id) return `/offers/${payload.product_offer_id}`
    if (payload?.product_id) return `/submissions/${payload.product_id}`
    return ''
  },
}

export default function App() {
  return (
    <Portal api={api} config={CONFIG}>
      <Route path="/agreement" element={<Agreement required />} />
      <Route element={<AgreementGate />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:id" element={<OrderDetail />} />
        <Route path="/messages/:id?" element={<Messages />} />
        <Route path="/submissions" element={<Submissions />} />
        <Route path="/submissions/new" element={<SubmissionEditor />} />
        <Route path="/submissions/:id" element={<SubmissionEditor />} />
        <Route path="/offers" element={<Offers />} />
        <Route path="/offers/:id" element={<OfferDetail />} />
        <Route path="/stock" element={<Stock />} />
        <Route path="/settlements" element={<Settlements />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/products" element={<Navigate to="/stock" replace />} />
        <Route path="/history" element={<Navigate to="/orders?group=dispatched" replace />} />
        <Route path="/support" element={<Navigate to="/messages" replace />} />
        <Route path="*" element={<div className="panel"><EmptyState title="Page not found" body="Choose a page from the menu." /></div>} />
      </Route>
    </Portal>
  )
}
