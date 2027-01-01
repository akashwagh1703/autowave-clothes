import { lazy } from 'react'
import { Navigate, Route } from 'react-router-dom'
import {
  BarChart3, Boxes, ExternalLink, FolderTree, Globe, History, LayoutDashboard, MessagesSquare, PackageCheck, RotateCcw,
  CreditCard, Settings, ShieldCheck, Shirt, ShoppingBag, Star, Store, TicketPercent, UserCog, Users, Wallet,
} from 'lucide-react'
import { Portal } from '@ui/Shell.jsx'
import { EmptyState } from '@ui/ui.jsx'
import { useSession } from '@ui/context.js'
import api from './api.js'

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Reports = lazy(() => import('./pages/Reports.jsx'))
const Orders = lazy(() => import('./pages/Orders.jsx'))
const OrderDetail = lazy(() => import('./pages/OrderDetail.jsx'))
const Invoice = lazy(() => import('./pages/Invoice.jsx'))
const Messages = lazy(() => import('./pages/Messages.jsx'))
const Returns = lazy(() => import('./pages/Returns.jsx'))
const Customers = lazy(() => import('./pages/Customers.jsx'))
const Products = lazy(() => import('./pages/Products.jsx'))
const ProductEditor = lazy(() => import('./pages/ProductEditor.jsx'))
const Categories = lazy(() => import('./pages/Categories.jsx'))
const Coupons = lazy(() => import('./pages/Coupons.jsx'))
const Reviews = lazy(() => import('./pages/Reviews.jsx'))
const Vendors = lazy(() => import('./pages/Vendors.jsx'))
const VendorProducts = lazy(() => import('./pages/VendorProducts.jsx'))
const Settlements = lazy(() => import('./pages/Settlements.jsx'))
const StoreSettings = lazy(() => import('./pages/StoreSettings.jsx'))
const PaymentSettings = lazy(() => import('./pages/PaymentSettings.jsx'))
const LoginSettings = lazy(() => import('./pages/LoginSettings.jsx'))
const Seo = lazy(() => import('./pages/Seo.jsx'))
const Team = lazy(() => import('./pages/Team.jsx'))
const ActivityLog = lazy(() => import('./pages/ActivityLog.jsx'))

const MENU = [
  { label: 'Overview', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view' },
    { to: '/reports', label: 'Reports', icon: BarChart3, permission: 'reports.view' },
  ] },
  { label: 'Sales', items: [
    { to: '/orders', label: 'Orders', icon: ShoppingBag, permission: 'orders.manage', counter: 'orders_attention' },
    { to: '/messages', label: 'Messages', icon: MessagesSquare, permission: 'orders.manage', counter: 'messages_waiting' },
    { to: '/returns', label: 'Returns', icon: RotateCcw, permission: 'orders.manage', counter: 'returns_pending' },
    { to: '/customers', label: 'Customers', icon: Users, permission: 'orders.manage' },
  ] },
  { label: 'Catalogue', items: [
    { to: '/products', label: 'Products', icon: Shirt, permission: 'catalogue.manage', counter: 'products_pending' },
    { to: '/categories', label: 'Categories', icon: FolderTree, permission: 'catalogue.manage' },
    { to: '/coupons', label: 'Coupons', icon: TicketPercent, permission: 'catalogue.manage' },
    { to: '/reviews', label: 'Reviews', icon: Star, permission: 'catalogue.manage', counter: 'reviews_pending' },
  ] },
  { label: 'Vendors', items: [
    { to: '/vendors', label: 'Vendors', icon: Store, permission: 'vendors.manage' },
    { to: '/vendor-products', label: 'Vendor stock', icon: Boxes, permission: 'vendors.manage' },
    { to: '/settlements', label: 'Settlements', icon: Wallet, permission: 'vendors.manage', counter: 'settlements_pending' },
  ] },
  { label: 'Configuration', items: [
    { to: '/settings', label: 'Store settings', icon: Settings, permission: 'settings.manage' },
    { to: '/payments', label: 'Payments', icon: CreditCard, permission: 'settings.manage' },
    { to: '/login-settings', label: 'Login settings', icon: ShieldCheck, permission: 'settings.manage' },
    { to: '/seo', label: 'Search listings', icon: Globe, permission: 'settings.manage' },
    { to: '/team', label: 'Team and roles', icon: UserCog, permission: 'users.manage' },
    { to: '/activity', label: 'Activity log', icon: History, permission: 'users.manage' },
  ] },
]

const CONFIG = {
  name: 'Admin portal',
  dark: true,
  loginPath: '/auth/admin/login',
  countersPath: '/admin/counters',
  headline: 'Run the whole store from one place.',
  intro: 'Orders, catalogue, vendors, settlements and store settings for AutoWave Clothes.',
  loginNote: 'For AutoWave Clothes staff only.',
  menu: MENU,
  readUser: ({ user }) => ({ ...user, isSuper: user.roles?.includes('super-admin') }),
  notificationLink: ({ payload }) => {
    if (payload?.conversation_id) return `/messages/${payload.conversation_id}`
    if (payload?.order_id) return `/orders/${payload.order_id}`
    if (payload?.return_number) return `/returns?q=${payload.return_number}`
    if (payload?.order_number) return `/orders?q=${payload.order_number}`
    if (payload?.product_id) return `/products/${payload.product_id}`
    return ''
  },
  headerExtra: (
    <a href={import.meta.env.VITE_STORE_URL || 'http://localhost:3000'} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm hidden sm:inline-flex"><ExternalLink size={15} />View store</a>
  ),
}

/** Hides pages the role may not open; the API enforces the same rule. */
function Page({ permission, children }) {
  const { can } = useSession()
  if (can(permission)) return children
  return <div className="panel"><EmptyState icon={PackageCheck} title="You do not have access to this page" body="Ask an administrator to add it to your role." /></div>
}

function Home() {
  const { can } = useSession()
  if (can('dashboard.view')) return <Dashboard />
  const first = MENU.flatMap((group) => group.items).find((item) => can(item.permission))
  return first ? <Navigate to={first.to} replace /> : <Page permission="dashboard.view" />
}

const page = (path, permission, element) => <Route key={path} path={path} element={<Page permission={permission}>{element}</Page>} />
const moved = (from, to) => <Route key={from} path={from} element={<Navigate to={to} replace />} />

export default function App() {
  return (
    <Portal api={api} config={CONFIG}>
      <Route path="/" element={<Home />} />
      {page('/reports', 'reports.view', <Reports />)}
      {page('/orders', 'orders.manage', <Orders />)}
      {page('/orders/:id', 'orders.manage', <OrderDetail />)}
      {page('/orders/:id/invoice', 'orders.manage', <Invoice />)}
      {page('/messages/:id?', 'orders.manage', <Messages />)}
      {page('/returns', 'orders.manage', <Returns />)}
      {page('/customers', 'orders.manage', <Customers />)}
      {page('/products', 'catalogue.manage', <Products />)}
      {page('/products/new', 'catalogue.manage', <ProductEditor />)}
      {page('/products/:id', 'catalogue.manage', <ProductEditor />)}
      {page('/categories', 'catalogue.manage', <Categories />)}
      {page('/coupons', 'catalogue.manage', <Coupons />)}
      {page('/reviews', 'catalogue.manage', <Reviews />)}
      {page('/vendors', 'vendors.manage', <Vendors />)}
      {page('/vendor-products', 'vendors.manage', <VendorProducts />)}
      {page('/settlements', 'vendors.manage', <Settlements />)}
      {page('/settings', 'settings.manage', <StoreSettings />)}
      {page('/payments', 'settings.manage', <PaymentSettings />)}
      {page('/login-settings', 'settings.manage', <LoginSettings />)}
      {page('/seo', 'settings.manage', <Seo />)}
      {page('/team', 'users.manage', <Team />)}
      {page('/activity', 'users.manage', <ActivityLog />)}
      {[['/supplier-products', '/vendor-products'], ['/banners', '/settings'], ['/homepage', '/settings'], ['/users', '/team'], ['/logs', '/activity']].map(([from, to]) => moved(from, to))}
      <Route path="*" element={<div className="panel"><EmptyState title="Page not found" body="Choose a page from the menu." /></div>} />
    </Portal>
  )
}
