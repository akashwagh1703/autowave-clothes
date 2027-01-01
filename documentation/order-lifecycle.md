# Order Lifecycle

AutoWave Admin is between the customer and the vendor at every stage. The API enforces each step.

```mermaid
flowchart TD
  paid[Customer pays] --> review[Admin reviews]
  review --> assign[Admin assigns a vendor]
  assign --> answer{Vendor answers}
  answer -->|Rejects| review
  answer -->|Approves| final{Admin decides}
  final -->|Declines| review
  final -->|Approves| pack[Vendor packs and dispatches]
  pack --> check[Admin checks the tracking details]
  check --> ship[Customer sees the parcel]
  ship --> deliver[Admin marks delivered]
  deliver --> settle[Vendor settlement]
  deliver --> returns[Return and refund through Admin]
```

## Three separate statuses

| Status | Stored in | Values |
| --- | --- | --- |
| Customer | `orders.status` | `pending_payment`, `confirmed`, `processing`, `partially_shipped`, `shipped`, `delivered`, `cancelled` |
| Admin review | `orders.review_status` | `pending_review`, `vendor_pending`, `action_required`, `approval_pending`, `in_fulfilment`, `dispatch_pending`, `completed` |
| Vendor | `supplier_orders.status` | `assigned`, `accepted`, `approved`, `packing`, `ready_to_dispatch`, `dispatched`, `delivered`, `rejected`, `cancelled` |

`accepted` means the vendor said yes. `approved` means Admin gave the final approval.

## Rules

- No vendor is chosen automatically, at payment or after a rejection.
- The dispatch time starts at Admin's approval.
- Stock is reserved when Admin assigns a vendor. Paid orders without a vendor are taken off the quantity the store offers.
- Customers never receive vendor names, costs, review stages or internal notes.
- Vendors see city and PIN code first, and the name and address only from approval until delivery. They never receive the customer's phone number or email.
- Conversations are either customer and Admin, or vendor and Admin.
- Every change is saved in `order_status_history` or `supplier_order_status_history` with its time and user. Vendor and Admin actions are also in the activity log.
