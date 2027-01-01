# Database Schema

PostgreSQL database: `autowave_clothes`. Timestamps are stored in UTC. Money uses `NUMERIC(12,2)`.

## Access

- `users`, `roles`, `permissions`, `role_permissions`, `user_roles`
- `login_settings`, `personal_access_tokens`

## Parties

- `customer_profiles`, `customer_addresses`
- `vendors`, `vendor_users`, `vendor_addresses`, `vendor_terms`

## Catalogue

- `categories`, `products`, `product_variants`, `product_media`
- `supplier_products`, `supplier_variant_stock`

## Shopping and orders

- `carts`, `cart_items`, `wishlists`, `wishlist_items`
- `orders`, `order_items`, `order_status_history`
- `supplier_orders`, `supplier_order_items`, `supplier_order_status_history`

## Payments, shipping, returns, finance

- `payments`, `payment_webhook_events`, `refunds`, `refund_items`
- `shipments`, `shipment_tracking_events`
- `returns`, `return_items`
- `supplier_settlements`, `supplier_settlement_items`

## Content and system

- `coupons`, `coupon_usages`, `reviews`
- `site_settings`, `media_assets`, `seo_metadata`
- `notifications`, `notification_templates`
- `audit_logs`, `admin_activity_logs`
- `newsletter_subscribers`

## ER overview

```mermaid
erDiagram
  users ||--o{ orders : places
  orders ||--|{ order_items : contains
  orders ||--|{ supplier_orders : splits
  vendors ||--o{ supplier_orders : fulfils
  products ||--|{ product_variants : has
  vendors ||--o{ supplier_products : maps
  supplier_products ||--|{ supplier_variant_stock : stocks
  orders ||--o{ payments : paid_by
  supplier_orders ||--o| shipments : ships
```
