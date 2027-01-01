# Admin User Guide

Sign in at http://localhost:5173. The menu shows only the pages your role can open.

Every list works the same way: search and filter at the top, click a column heading to sort, click a row to open it. Filters are kept in the page address, so a filtered list can be bookmarked or shared.

## Overview

- **Dashboard**: work waiting for you, sales for the last 14 days, latest orders and low stock.
- **Reports**: sales, products, categories, vendors, refunds and stock for any dates. Tables export to CSV. Days are Indian calendar days.

## Sales

- **Orders**: every paid order comes to you first. *Needs you* lists the ones waiting for your decision. The page shows items, payment, vendors, messages and the full activity with names and times.
  - *Assign vendor*: choose a vendor for each item. The list shows free stock and cost, best choice first.
  - *Approve* or *Decline*: your final decision after the vendor approves. The vendor cannot pack before it.
  - *Move to another vendor* or *Take back*: possible any time before dispatch, with a reason.
  - *Check and inform customer*: check the courier and tracking number the vendor entered. The customer sees the parcel only after this.
  - *Mark delivered*: closes the vendor order. The vendor can then be paid for it.
  - *Cancel order* releases stock and records the refund.
- **Returns**: approve, mark received, then refund. The suggested amount is what the customer paid for those pieces, without shipping.
- **Messages**: customer questions, complaints and cancellation requests, and vendor messages, in separate conversations. To accept a cancellation, cancel the order. To refuse it, reply and close the conversation.
- **Customers**: order history and spending. A blocked customer cannot sign in.

**Payments**: open Payments to switch Razorpay, PhonePe and cash on delivery on or off, paste sandbox or live keys, and copy each webhook URL.

**Refunds are recorded, not sent.** Refund a Razorpay or PhonePe payment in that gateway first, then enter its refund ID. For cash on delivery, record the cash or bank refund reference.

## Catalogue

- **Products**: create the product, then add photos. When you publish it, every active vendor sees it under *Available products*. Each vendor can accept with their SKU, cost and stock, or decline. Open the product and *Select* a vendor who accepted. Until you select them, they cannot receive orders for that product. Vendors can also send products from their portal. Those wait under *To approve*. Open one, edit anything needed, then *Approve and publish*, or *Send back* with a note. The vendor cannot publish. Prices are ₹399 to ₹1,599 per piece. A product sells only when it is published and a selected vendor has stock. CSV import saves nothing if any row has an error.
- **Categories**, **Coupons** and **Reviews**: a used coupon can be turned off but not deleted.

## Vendors

- **Vendors**: onboard a partner in steps: business, contact and sign-in, pickup address, then working terms. Upload the logo after the vendor is created. The vendor must accept the vendor terms before orders, stock, messages and settlements open. Suspending a vendor signs them out.
- **Vendor stock**: who supplies each product, at what cost. You can still link a vendor here yourself. The lowest priority number is suggested first, then the lowest cost. You make the final choice on the order.
- **Settlements**: choose a vendor and dates, check the orders, create it, pay the vendor, then mark it as paid. An order can only be in one settlement.

## Configuration

- **Store settings**: announcement, support contact, coupons on the Offers page, shipping charge, free shipping amount and homepage slides. The store shows changes within a minute.
- **Search listings**: title and description of store pages in Google.
- **Team and roles**: who can sign in and what they can open.
- **Activity log**: who changed what, with values before and after.
