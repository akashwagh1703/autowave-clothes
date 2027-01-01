# AutoWave Clothes Architecture

## Purpose

AutoWave Clothes is a single-brand ecommerce business. Customers buy from the AutoWave brand. Private suppliers fulfil assigned items. Supplier identity, cost, and IDs never appear in customer APIs.

## Runtime

- Customer website: Next.js, SEO-first
- Admin portal: React + Vite
- Vendor portal: React + Vite, separate auth and branding
- Backend: Laravel 13 REST API
- Database: PostgreSQL
- Media: MinIO via S3-compatible API
- Queue/cache: database drivers
- Redis is not used

## Order model

One customer order can contain items from multiple vendors. After payment, the backend splits fulfilment into vendor-specific `supplier_orders`. Customers see one order and shipment tracking. Vendors see only their assigned supplier orders.

## Security boundaries

- Customer identity comes from Firebase Authentication + Sanctum token
- Admin and vendor identity comes from backend auth context
- Vendor queries always scope by authenticated `vendor_id`
- Frontend-supplied vendor IDs, payment status, and supplier cost are ignored
