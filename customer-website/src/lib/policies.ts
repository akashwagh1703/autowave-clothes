export type PolicySection = { heading: string; body: string[] }

export const policies: Record<string, { title: string; description: string; sections: PolicySection[] }> = {
  "shipping-policy": {
    title: "Shipping Policy",
    description: "How AutoWave Clothes packs, ships and delivers nightwear orders across India.",
    sections: [
      {
        heading: "1. About this policy",
        body: [
          "This shipping policy explains how AutoWave Clothes delivers nightwear ordered on this website. It covers delivery area, PIN code checks, shipping charges, packing, dispatch, estimated timing, tracking, and what happens if an address or parcel needs attention.",
          "AutoWave Clothes sells nightwear for women, girls and kids. Shipping, order questions and delivery support are handled by AutoWave Clothes. {Contact}.",
        ],
      },
      {
        heading: "2. Where we deliver",
        body: [
          "Orders are delivered to addresses in India. Checkout needs a delivery address with a valid 6-digit Indian PIN code. The PIN code must start with a digit from 1 to 9.",
          "A delivery address also needs the recipient name, a 10-digit Indian mobile number starting with 6, 7, 8 or 9, the first address line, city and state. A second address line, landmark and an alternate mobile number are optional. The alternate number must be different from the delivery mobile number.",
          "The delivery address saved on the order is the address used for packing and dispatch. Please check the name, mobile number, street, landmark, city, state and PIN code before you confirm the order.",
        ],
      },
      {
        heading: "3. PIN code check",
        body: [
          "On a product page you can enter a PIN code and use Check PIN. A valid 6-digit Indian PIN code shows the estimate “Usually 3-7 days after dispatch.” The same check can also look up the city and state for that PIN code when the lookup is available.",
          "The PIN check confirms that the PIN code format is valid. Delivery timing still depends on the destination and courier availability. An invalid PIN code cannot be used for checkout.",
        ],
      },
      {
        heading: "4. Shipping charges",
        body: [
          "{shipping}",
          "The shipping charge is calculated at checkout from the current store rates and is shown before you confirm the order. The amount on that checkout screen is the shipping amount charged for that order.",
          "Free-shipping is based on the payable product amount after any coupon discount. Shipping is added after that product amount. Tax is calculated on the payable product amount. Shipping is not included in the tax calculation.",
          "If a coupon reduces the payable product amount below the free-shipping threshold, the flat shipping charge applies. If the payable product amount reaches the free-shipping threshold, shipping is complimentary.",
        ],
      },
      {
        heading: "5. Order total shown at checkout",
        body: [
          "Checkout shows the product subtotal, any coupon discount, shipping, tax at 5% on the payable product amount, and the grand total. Please review that total before you pay or place a cash-on-delivery order.",
          "A product that is no longer available, or that is no longer available in the chosen quantity, must be removed or updated in the cart before checkout can continue.",
        ],
      },
      {
        heading: "6. Packing and dispatch",
        body: [
          "Confirmed orders are packed in AutoWave or plain packaging and then dispatched. Dispatch starts after the order is confirmed. An online order is confirmed after payment succeeds. A cash-on-delivery order is confirmed when the order is placed.",
          "An order may travel in more than one parcel when the pieces are packed separately. In that case Account can show the order as partly shipped until every parcel is on its way.",
          "If a product page includes shipping information for that piece, that note also applies to the order of that piece.",
        ],
      },
      {
        heading: "7. Delivery time",
        body: [
          "Delivery usually takes 3-7 days after dispatch. This is an estimate. Actual timing depends on the destination, courier availability and local delivery conditions.",
          "The estimate starts after dispatch. Time spent confirming payment, preparing the order and packing is separate from the 3-7 day delivery estimate.",
          "A delayed parcel can be followed from Account. If tracking shows no movement, contact customer care with the order number.",
        ],
      },
      {
        heading: "8. Tracking",
        body: [
          "After AutoWave Clothes checks the courier details, the courier name and tracking number are shared on the order in Account. Tracking appears once those details are confirmed for the customer.",
          "Order progress in Account shows placed, confirmed, being prepared, on its way, and delivered. A cancelled order is shown as cancelled.",
          "Please keep the mobile number on the delivery address reachable so the courier can contact you for delivery.",
        ],
      },
      {
        heading: "9. Delivery problems",
        body: [
          "If the address is incomplete, the PIN code is wrong, or nobody is available to receive the parcel, delivery can be delayed or returned to the courier. Contact customer care with the order number as soon as you notice an address mistake.",
          "An address can be corrected more easily before dispatch. After dispatch, a change depends on the courier and may not always be possible.",
          "If a parcel arrives damaged, opened, or with the wrong piece, keep the packaging and contact customer care with the order number, a short description, and photos if you can share them. AutoWave Clothes will review the order and tell you the next step.",
        ],
      },
      {
        heading: "10. Invoice and order records",
        body: [
          "An invoice is available from Account after an online payment is confirmed, and after a cash-on-delivery order is placed. The invoice shows the products, shipping, tax, discount and grand total recorded on the order.",
          "Please include the order number whenever you write about shipping or delivery. Order numbers on this store start with AW.",
        ],
      },
      {
        heading: "11. Related policies and contact",
        body: [
          "Cancellation before dispatch is covered by the cancellation policy. Returns and exchanges after delivery are covered by the return policy and the exchange policy.",
          "For a shipping or delivery question, {contact}. {hours} Please include the order number when you write about an existing purchase.",
        ],
      },
    ],
  },
  "return-policy": {
    title: "Return Policy",
    description: "When AutoWave Clothes nightwear can be returned, how a request is reviewed, and how refunds are calculated.",
    sections: [
      {
        heading: "1. About this policy",
        body: [
          "This return policy explains when a delivered nightwear order can be returned to AutoWave Clothes, what condition is required, how to send a request, how the request is reviewed, and how a refund is calculated.",
          "The product page shows whether a piece is marked return-eligible. Please read that note before you order. Returns, refunds and after-sales support are handled by AutoWave Clothes. {Contact}.",
        ],
      },
      {
        heading: "2. When a return can be requested",
        body: [
          "A return can be requested after the order is marked delivered. Return-eligible products can be requested within 7 days of delivery.",
          "You can request a return for the full quantity or for part of a delivered line. Account shows how many pieces of each item can still be returned.",
          "A piece that was already returned in an earlier request that was not rejected cannot be returned again in the same quantity.",
        ],
      },
      {
        heading: "3. Condition required",
        body: [
          "The item must be unused, unwashed and returned with original tags. Nightwear that has been worn, washed, altered, damaged after delivery, or returned without original tags may not be accepted.",
          "Please keep the item in the condition in which it was delivered until the return is reviewed. Hygiene products that have been opened or tried on may be refused.",
        ],
      },
      {
        heading: "4. How to request a return",
        body: [
          "Log in, open the delivered order in Account, choose Return items, select the quantity for each piece, and write the reason. The reason can be up to 180 characters. After you hold to confirm, the request is sent to AutoWave Clothes.",
          "You can also contact customer care with the order number, product name, size, colour and the reason for the return.",
          "After the request is sent, Account shows the return number and the current status: requested, approved, received, refunded, or not accepted.",
        ],
      },
      {
        heading: "5. Review of the request",
        body: [
          "AutoWave Clothes reviews the request against this policy, the product’s return-eligible note, the delivery date, the quantity still available to return, and the condition of the item.",
          "A requested return can be approved or marked not accepted. An approved return can then be marked received after the item is back and checked. A received return can then be refunded.",
          "If a return is marked not accepted, Account shows that status. You can contact customer care with the return number if you need the reason explained.",
        ],
      },
      {
        heading: "6. Sending the item back",
        body: [
          "After a return is approved, follow the instructions from customer care for sending the item back. Please wait for approval before sending a parcel, so the return can be matched to the correct order and return number.",
          "Pack the unused item with original tags. Include the order number and return number with the parcel. Keep any courier receipt until the return is marked received.",
        ],
      },
      {
        heading: "7. Items that may not be accepted",
        body: [
          "Nightwear that has been worn, washed, or is missing tags may not be accepted. Products marked as not return-eligible cannot be returned except where required by law.",
          "A request made before delivery, a request for a quantity already returned, or a request for an item that is not part of the order cannot be processed as a return.",
          "If the item fails the condition check after it is received, AutoWave Clothes can mark the return as not accepted and will explain the next step through customer care.",
        ],
      },
      {
        heading: "8. How the refund amount is calculated",
        body: [
          "The refund is based on the returned pieces and the amount recorded on the order. The suggested refund is the share of what was paid for the goods after discount, plus the related tax, without shipping.",
          "Shipping charged on the original order is not included in that suggested return refund. If a coupon reduced the product amount, the refund follows the discounted amount recorded on the order.",
          "A refund cannot be more than the amount still refundable on the order. The amount still refundable is the paid grand total minus any refund already processed.",
        ],
      },
      {
        heading: "9. How the refund is paid",
        body: [
          "Refunds are processed after the returned item is received and checked, and after the original payment is recorded as paid.",
          "For an online payment, AutoWave Clothes refunds through the original payment method and records the refund reference. The time for the amount to appear depends on the payment provider and your bank or UPI app.",
          "For cash on delivery, the refund is arranged as a cash or bank refund after the delivery amount has been collected, and a reference is recorded. If cash on delivery was never collected, there is no collected amount to refund.",
          "When a refund is processed, Account and your notifications show that the refund for that return number has been processed.",
        ],
      },
      {
        heading: "10. Exchange instead of return",
        body: [
          "If you need a different available size or colour of the same product, see the exchange policy. An exchange depends on stock. If the requested variant is unavailable, a return may be offered instead for an eligible product.",
        ],
      },
      {
        heading: "11. Damaged, wrong or missing items",
        body: [
          "If the delivered item is damaged, incorrect, or missing from the parcel, contact customer care with the order number before using the piece. AutoWave Clothes will review the order and tell you whether a replacement, return or refund applies.",
        ],
      },
      {
        heading: "12. Contact",
        body: [
          "Please include the order number and, if you already have one, the return number. {Contact}. {hours}",
        ],
      },
    ],
  },
  "exchange-policy": {
    title: "Exchange Policy",
    description: "How to request a size or colour exchange for eligible AutoWave Clothes nightwear, and what happens if stock is unavailable.",
    sections: [
      {
        heading: "1. About this policy",
        body: [
          "This exchange policy explains when AutoWave Clothes nightwear can be exchanged for a different available size or colour of the same product, what condition is required, and how to make the request.",
          "The product page shows whether exchange is available for that piece where the policy allows. Exchanges and after-sales support are handled by AutoWave Clothes. {Contact}.",
        ],
      },
      {
        heading: "2. What can be exchanged",
        body: [
          "Exchange-eligible products can be requested within 7 days of delivery for a different available size or colour of the same product.",
          "An exchange is for the same product. A change to a different product is handled as a return of an eligible piece, followed by a new order if you still want another item.",
          "The item must be unused, unwashed and returned with original tags. Worn, washed, altered or untagged nightwear may not be accepted for exchange.",
        ],
      },
      {
        heading: "3. Stock and alternatives",
        body: [
          "Exchanges depend on stock of the size or colour you ask for. AutoWave Clothes checks availability before confirming an exchange.",
          "If the requested variant is unavailable, a return may be offered instead for a return-eligible product. If the product is not return-eligible, customer care will explain the options that apply to that order.",
        ],
      },
      {
        heading: "4. How to request an exchange",
        body: [
          "Contact customer care with the order number, product name, the size and colour received, and the size or colour you need. Please send the request within 7 days of delivery.",
          "Account currently has a return request for delivered items. An exchange request is made through customer care so the replacement size or colour can be checked against stock.",
          "Please wait for confirmation before sending the original item. Customer care will tell you how to send it and how the replacement will be dispatched.",
        ],
      },
      {
        heading: "5. Price difference",
        body: [
          "An exchange is for another available size or colour of the same product. The selling price of a published piece stays with that product. If a replacement cannot be supplied, a return refund for an eligible piece follows the return policy.",
          "Any amount already paid remains recorded on the original order until the exchange or return is completed.",
        ],
      },
      {
        heading: "6. Delivery of the replacement",
        body: [
          "After the original item is received and accepted, the replacement is dispatched to the delivery address on the order unless customer care agrees a corrected Indian address.",
          "Replacement delivery usually takes 3-7 days after the replacement is dispatched. Timing depends on the destination and courier availability. Tracking is shared on the order after AutoWave Clothes confirms the courier details.",
        ],
      },
      {
        heading: "7. Items that may not be exchanged",
        body: [
          "Products that are not marked exchange-eligible cannot be exchanged except where required by law. Nightwear that has been worn, washed or is missing tags may also be refused.",
          "A request made more than 7 days after delivery, or before the order is delivered, may be refused.",
        ],
      },
      {
        heading: "8. Related policies and contact",
        body: [
          "Returns and refunds are covered by the return policy. Shipping of a replacement follows the shipping policy. {shipping}",
          "Please include the order number when you write about an exchange. {Contact}. {hours}",
        ],
      },
    ],
  },
  "cancellation-policy": {
    title: "Cancellation Policy",
    description: "When an AutoWave Clothes order can be cancelled, how a cancellation request is confirmed, and how a paid amount is refunded.",
    sections: [
      {
        heading: "1. About this policy",
        body: [
          "This cancellation policy explains when you can ask to cancel an AutoWave Clothes order, when AutoWave Clothes can still cancel it, and what happens to payment after a confirmed cancellation.",
          "Cancellation support is handled by AutoWave Clothes. {Contact}.",
        ],
      },
      {
        heading: "2. When you can ask to cancel",
        body: [
          "You can ask to cancel while the order is awaiting payment, confirmed, or being prepared. Open the order in Account and choose Cancel order, or contact customer care with the order number.",
          "The Account button sends a cancellation request. Please write the reason, then hold to cancel. AutoWave Clothes confirms the cancellation on the order after review.",
          "Only one open cancellation request is accepted for the same order. If you already asked to cancel, wait for the reply on that request.",
        ],
      },
      {
        heading: "3. When the order can still be cancelled",
        body: [
          "AutoWave Clothes can cancel an order while no part of it has been dispatched. If any part of the order has already been dispatched, the order cannot be cancelled. After delivery, the return policy applies to an eligible piece.",
          "An order that is already cancelled stays cancelled. A cancelled order cannot be paid or marked as cash collected.",
        ],
      },
      {
        heading: "4. After dispatch",
        body: [
          "After dispatch, cancellation may no longer be possible. If the order is partly shipped or fully on its way, use tracking in Account and contact customer care with the order number.",
          "If a dispatched piece is return-eligible, you can request a return after the order is delivered, following the return policy.",
        ],
      },
      {
        heading: "5. Unpaid online orders",
        body: [
          "An online order stays awaiting payment until the payment succeeds. You can pay from Account while the order is still awaiting payment. You can also ask to cancel it while it is awaiting payment.",
          "If an unpaid online order is cancelled, no payment has been collected, so there is no paid amount to refund. The invoice is not issued while the order is still awaiting payment.",
        ],
      },
      {
        heading: "6. Refund after a paid cancellation",
        body: [
          "If the order was already paid, AutoWave Clothes records the refund of the amount still refundable when the cancellation is confirmed. That amount is the paid grand total minus any refund already processed.",
          "An online payment is refunded through the original payment method, and the refund reference is recorded. The time for the amount to appear depends on the payment provider and your bank or UPI app.",
          "A cash-on-delivery order is confirmed when it is placed. Cash is collected on delivery. If a cash-on-delivery order is cancelled before cash is collected, there is no collected amount to refund. If cash was already collected, the refund is arranged as a cash or bank refund and a reference is recorded.",
        ],
      },
      {
        heading: "7. Coupon on a cancelled order",
        body: [
          "If a cancelled order used a coupon, that coupon use is released with the cancellation, subject to the coupon’s own dates, minimum order and usage limits if you place a later order.",
        ],
      },
      {
        heading: "8. If an item is unavailable",
        body: [
          "If an item becomes unavailable after you order, AutoWave Clothes will arrange it another way, cancel the item, or refund as appropriate. If a paid order is cancelled for this reason, the refund follows the same paid-refund rules in this policy.",
          "Stock is checked again at checkout. A product that is no longer available in the chosen quantity cannot be ordered until the cart is updated.",
        ],
      },
      {
        heading: "9. AutoWave Clothes may cancel",
        body: [
          "AutoWave Clothes may refuse or cancel an order if stock is unavailable, payment is not completed, the delivery details cannot be used, or the order cannot be fulfilled. If a paid order is cancelled, the refundable paid amount is recorded as a refund.",
        ],
      },
      {
        heading: "10. Contact",
        body: [
          "Please include the order number when you ask to cancel or ask about a cancellation refund. {Contact}. {hours}",
        ],
      },
    ],
  },
  "privacy-policy": {
    title: "Privacy Policy",
    description: "How AutoWave Clothes collects, uses and shares customer details for login, orders, delivery, returns and support.",
    sections: [
      {
        heading: "1. About this policy",
        body: [
          "This privacy policy explains what customer details AutoWave Clothes uses on this website, why those details are used, who receives them, and how you can review or ask about them.",
          "AutoWave Clothes sells nightwear for women, girls and kids. Customer support is handled by AutoWave Clothes. {Contact}.",
        ],
      },
      {
        heading: "2. Details we collect",
        body: [
          "When you log in, we use Google, email or a verified Indian mobile number. After login you can save your name. A verified mobile number cannot be changed from Account.",
          "For delivery we use the recipient name, delivery mobile number, optional alternate mobile number, address lines, landmark, city, state, PIN code and country recorded on the saved address.",
          "For an order we keep the products, sizes, colours, quantities, prices, coupon, discount, shipping, tax, grand total, payment method, payment status, delivery address, order status and any customer note recorded at checkout.",
          "For support we keep the messages you send, including order questions, cancellation reasons and return reasons, together with the order or return number they relate to.",
          "If you subscribe to the newsletter, we keep the email address you enter and the subscribed status.",
        ],
      },
      {
        heading: "3. Login and verification",
        body: [
          "Customer login uses Firebase Authentication. You can login with Google, email and password, or a 10-digit Indian mobile number. Mobile login sends a 6-digit OTP by SMS through Firebase. Please do not share that OTP with anyone.",
          "If you register with email, we may ask you to verify that email before login. Password reset for an email account is sent by Firebase to that email address.",
          "Google or email login still needs a verified Indian mobile number before checkout, because delivery and order updates use that number.",
          "After a successful login, the website stores a customer sign-in token in this browser so you stay logged in on this device. A guest cart token is also stored in this browser so the cart can be kept before login.",
        ],
      },
      {
        heading: "4. How we use these details",
        body: [
          "We use customer details to create and secure the account, keep the cart, calculate checkout totals, take or confirm payment, pack and deliver the order, issue the invoice, share tracking, handle cancellation, returns and refunds, and reply to customer care messages.",
          "We use the newsletter email only after you subscribe, to send newsletter messages.",
          "We use order and payment records to confirm what was ordered, what was paid, and what was refunded.",
        ],
      },
      {
        heading: "5. Who receives your details",
        body: [
          "Your name, delivery mobile number and delivery address are shared only as needed to pack and deliver the order. Supplier names are not shown on the store. Customer support is handled by AutoWave Clothes.",
          "Online payment is processed by the payment method shown at checkout, such as Razorpay or PhonePe when that method is switched on. Those payment providers process the payment details needed to complete the transaction.",
          "Courier details are used to deliver the parcel. After AutoWave Clothes confirms those details, the courier name and tracking number are shown on your order in Account.",
        ],
      },
      {
        heading: "6. Payment information",
        body: [
          "AutoWave Clothes does not store full card numbers. Card, UPI, netbanking or wallet details entered on a payment page are handled by the payment provider for that transaction.",
          "The store keeps the payment method, payment status, payable total and, after a refund, the refund amount and refund reference needed for the order record.",
          "Cash on delivery is collected on delivery when that method is switched on and available for the order total. The order record then shows whether the cash-on-delivery amount has been marked collected.",
        ],
      },
      {
        heading: "7. What we do not show on the store",
        body: [
          "The customer website shows AutoWave Clothes as the seller and support contact. Supplier names are not shown to customers.",
          "Admin and vendor portals are separate from this customer website.",
        ],
      },
      {
        heading: "8. How long records are kept",
        body: [
          "Order, invoice, payment, cancellation, return and refund records are kept so the purchase can be fulfilled, supported and accounted for. Support messages are kept with the related order or question.",
          "You can log out from Account on this device. Logging out removes the customer sign-in token from this browser. Order records remain with AutoWave Clothes for the completed purchase.",
        ],
      },
      {
        heading: "9. Your choices",
        body: [
          "You can review and update your name and saved addresses from Account. You can review orders, invoices, tracking, cancellation requests and return requests from Account.",
          "You can choose not to subscribe to the newsletter. Newsletter signup is optional.",
          "For a privacy question, or to ask about the details held for your mobile number or order, {contact}. Please include your mobile number or order number. {hours}",
        ],
      },
      {
        heading: "10. Children and family orders",
        body: [
          "The store sells nightwear for women, girls and kids. Checkout and the customer account are used by the adult who logs in and places the order. Delivery and support details are used for that order.",
        ],
      },
      {
        heading: "11. Updates to this policy",
        body: [
          "If this privacy policy changes, the updated text and date will be published on this page. Please read this page when you place an order or send a support request.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms and Conditions",
    description: "Terms for browsing, ordering, paying, delivery, cancellation, returns and support on AutoWave Clothes.",
    sections: [
      {
        heading: "1. These terms",
        body: [
          "These terms apply when you browse this website, create an account, or place an order with AutoWave Clothes. By using the website or placing an order, you agree to these terms and the published shipping, cancellation, return, exchange and privacy policies.",
          "If a policy page and these terms both cover the same order step, the more specific policy for that step applies, and these terms continue to apply to the rest of the order.",
          "The last updated date at the top of this page is the date of the current published terms.",
        ],
      },
      {
        heading: "2. The store",
        body: [
          "AutoWave Clothes sells nightwear for women, girls and kids. The customer website is the store. Customers buy from AutoWave Clothes. Orders, delivery questions and after-sales support are handled by AutoWave Clothes.",
          "Supplier names are not shown on the store. Packing and dispatch are arranged for the brand. Please contact AutoWave Clothes for any order question.",
          "Published product prices are between ₹399 and ₹1,599 per piece. That range is the price of one piece. Quantity and order totals are not limited by that per-piece range.",
        ],
      },
      {
        heading: "3. Browsing and product information",
        body: [
          "Product pages show the information recorded for each item, including size, colour, price, and, where recorded, fabric, wash care and shipping notes. Please check size, colour and care information before ordering.",
          "The product page also shows whether the piece is marked return-eligible, and whether exchange is available where the policy allows.",
          "Product photos are shown to help you choose. Colour can look slightly different on different screens. The recorded product details on the page are the details used for the order.",
        ],
      },
      {
        heading: "4. Account and login",
        body: [
          "Checkout requires login. You can login with Google, email and password, or a 10-digit Indian mobile number and OTP.",
          "A verified Indian mobile number is required before the order is placed. You are responsible for keeping access to that mobile number, email account or Google account. A verified mobile number cannot be changed from Account. You can save your name and delivery addresses after login.",
          "Please give accurate delivery details. An incomplete or incorrect address can delay dispatch or delivery.",
        ],
      },
      {
        heading: "5. Cart and stock",
        body: [
          "You can add available sizes and colours to the cart. Quantity is limited by the stock available for that variant. A product that is no longer available, or no longer available in the requested quantity, must be updated before checkout.",
          "Adding a piece to the cart does not reserve it until the order is placed and confirmed. Prices and availability can change before you confirm checkout. The checkout total is the amount for that order.",
        ],
      },
      {
        heading: "6. Prices, coupons, shipping and tax",
        body: [
          "All store prices are in Indian rupees. The payable amount, including shipping and tax, is shown at checkout before you confirm the order.",
          "A coupon can be applied at checkout if it is active, within its dates, above its minimum order, within its usage limit, and not already used by your account. The discount is shown on the checkout total.",
          "{shipping} Shipping is calculated on the payable product amount after discount. Tax is 5% of the payable product amount. Shipping is not included in that tax calculation.",
          "Current offers published on the Offers page are applied only when the coupon is accepted at checkout. The final discount is the discount shown on that checkout total.",
        ],
      },
      {
        heading: "7. Payment",
        body: [
          "Checkout lists the payment methods available for that order total. Those methods can include online payment through Razorpay or PhonePe when they are switched on, and cash on delivery when it is switched on. Cash on delivery is also limited by any maximum order amount set for that method.",
          "An online order stays awaiting payment until payment succeeds. You can complete payment from Account while the order is awaiting payment. The order is confirmed after payment succeeds.",
          "A cash-on-delivery order is placed with the cash-on-delivery method and is confirmed when the order is placed. Cash is collected on delivery. The invoice for a cash-on-delivery order can show the amount due until that collection is recorded.",
          "AutoWave Clothes does not store full card numbers. Payment pages of the selected provider collect the payment details for that transaction.",
          "Please pay only the grand total shown at checkout for that order. If payment fails, the order can remain awaiting payment until you pay or ask to cancel.",
        ],
      },
      {
        heading: "8. Order confirmation and invoice",
        body: [
          "After an order is confirmed, Account shows the order number, status, items and totals. Order numbers on this store start with AW. An invoice is available after an online payment is confirmed, and after a cash-on-delivery order is placed.",
          "The invoice is a computer-generated record of the order. It shows products, discount, shipping, tax and the grand total recorded at confirmation.",
          "Please keep the order number for tracking, cancellation, return, exchange and support.",
        ],
      },
      {
        heading: "9. Fulfilment, dispatch and delivery",
        body: [
          "After confirmation, the order is prepared and dispatched to the delivery address. Delivery is within India. Delivery usually takes 3-7 days after dispatch. Timing depends on the destination and courier availability.",
          "Tracking is shared on the order after AutoWave Clothes confirms the courier details. An order can be partly shipped if more than one parcel is used.",
          "Full shipping rules are in the shipping policy.",
        ],
      },
      {
        heading: "10. Cancellation",
        body: [
          "You can ask to cancel while the order is awaiting payment, confirmed, or being prepared. AutoWave Clothes can cancel the order while no part of it has been dispatched. After dispatch, cancellation may not be possible.",
          "A paid cancelled order is refunded for the amount still refundable, following the cancellation policy.",
        ],
      },
      {
        heading: "11. Returns, exchanges and refunds",
        body: [
          "Return-eligible products can be requested within 7 days of delivery if the item is unused, unwashed and returned with original tags. The return policy explains the request, review and refund calculation.",
          "Exchange-eligible products can be requested within 7 days of delivery for a different available size or colour of the same product, following the exchange policy.",
          "A return refund is the share of the goods amount after discount, plus related tax, without shipping, and cannot exceed the amount still refundable on the order.",
        ],
      },
      {
        heading: "12. Unavailable items and refused orders",
        body: [
          "AutoWave Clothes may refuse or cancel an order if stock is unavailable, payment is not completed, the delivery details cannot be used, or the order cannot be fulfilled.",
          "If an item becomes unavailable, AutoWave Clothes will arrange it another way, cancel the item, or refund as appropriate.",
        ],
      },
      {
        heading: "13. Customer care",
        body: [
          "Order questions, delivery questions and after-sales support are handled by AutoWave Clothes. Please include the order number when you write about an existing purchase.",
          "{Contact}. {hours} You can also track orders, request cancellation, request a return, and send a message from Account.",
        ],
      },
      {
        heading: "14. Acceptable use",
        body: [
          "Please use the website to browse and order nightwear for genuine purchases. Do not attempt to interfere with login, checkout, payment, or another customer’s account or order.",
          "Do not submit false delivery details, false return reasons, or repeated OTP requests intended to disrupt the store.",
        ],
      },
      {
        heading: "15. Website content",
        body: [
          "The AutoWave Clothes name, logo, product text and website layout belong to AutoWave Clothes or are used with permission. Please do not copy the store content for another shop without permission.",
        ],
      },
      {
        heading: "16. Privacy",
        body: [
          "Customer details are used as described in the privacy policy. That policy covers login, addresses, orders, payment status, support messages, newsletter email and browser sign-in tokens.",
        ],
      },
      {
        heading: "17. Changes",
        body: [
          "AutoWave Clothes may update these terms or the related policies. The updated text will be published on the relevant page with a new last updated date. An order already placed follows the terms and policies published when that order was placed, together with any later change required by law.",
        ],
      },
      {
        heading: "18. Governing law",
        body: [
          "These terms are governed by the laws of India. The store delivers orders within India.",
        ],
      },
      {
        heading: "19. Contact",
        body: [
          "For a question about these terms or an existing order, {contact}. Please include the order number when you write about a purchase.",
        ],
      },
    ],
  },
}
