# Northstore: e-commerce store with admin dashboard

## Demo logins
| Role | Email | Password |
|---|---|---|
| Admin | `northstore@gmail.com` | `northstore` |
| Customer | `aarav@example.com` | `northstore` |

Other sample customers, with the same password: `priya@example.com`, `kabir@example.com`, `neha@example.com`, `rohan@example.com`. Sign in at `/login`; the admin area is at `/admin`. These work on the demo database. A new database uses the logins you choose when seeding it.

A men's clothing store (tops and bottoms): a customer shopping journey and an admin area, built with React, Express and MongoDB. All sample data is synthetic.

## Features
- Home page banner (one picture or a slideshow, each with its own crop for computers and phones, plus an offer text while products are on sale) and sign-up popup, both edited in Admin > Storefront; the popup shows once per visit to signed-out visitors
- Live search: product suggestions while typing, with spelling correction; also finds product codes
- Header icons for search, account, favourites and cart; favourites and the cart are kept in the customer's account, or in the browser until they sign in
- Catalogue with images, search, category filter (Tops, Bottoms), size, price and on-sale filters and sorting (icons on either side above the products; filters open in a panel from the left), size selection, a quick view (the + on each product) to add to the cart without leaving the shop, and product pages with a share button and recommendations (same category first, then closest in price)
- Cart with server-calculated subtotal, discount, shipping and total
- Validated checkout, order history, order status and activity timeline
- Admin: create, edit, search and deactivate products, each with an automatic product code; search and manage orders; discount codes
- Bonus: Razorpay test-mode payments with signature verification and webhook, inventory and low-stock alerts, order timeline, server-validated discount codes

- Support chat: a Groq-hosted model answers from the store's policies and live products
- Product reviews: star rating and comment from customers whose order was delivered; admins can delete them
- Invoice for every order that has been sent, to view, print or download as a PDF, for its customer and admins; before that, an order summary
- Order emails and password reset, when an email account is set up
- Unpaid online orders are cancelled after 30 minutes; refunds are sent through Razorpay from the admin area

## Why this stack
- **React + Vite:** small, fast single-page app
- **Express:** explicit middleware, so authorization is easy to follow and test
- **MongoDB + Mongoose:** an order embeds snapshots of its lines, so later price edits do not change old orders
- **Zod:** one strict schema per request body

## Run it
Prerequisites: Node 20+.

### Quick demo (no database to install)
```bash
npm install
npm run dev:memory
```
Open http://localhost:4000. The admin login is printed in the terminal. The first run downloads a MongoDB binary. Data is deleted when you stop it.

### With your own database
```bash
npm install
cp .env.example .env     # fill in JWT_SECRET and ADMIN_PASSWORD
npm run seed             # admin, sample products, discount codes
npm run dev              # http://localhost:5173
```
Optional demo data: `npm run seed:samples` adds five made-up customers with orders, invoices and reviews (all labelled as samples), plus ten more products. It prints the customers' password when it creates them; `-- --new-password` resets it. Sample orders do not change stock but do count in the admin totals. Remove them before going live with `npm run seed:samples -- --remove`.

`npm run seed:sale` puts six of the seeded products on sale: today's price becomes the crossed-out original and a lower price is charged. Products whose price was changed in the admin panel are left alone. Undo it with `npm run seed:sale -- --remove`.

Production build: `npm run build && npm start`.

MongoDB must be a replica set, because orders use transactions. Atlas always is, and `dev:memory` sets one up; for a local MongoDB, start it with `--replSet rs0` and run `rs.initiate()` once.

### Environment variables
| Name | Needed | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | Local MongoDB or Atlas |
| `JWT_SECRET` | yes | 32+ random characters, signs sessions |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for seeding | Creates or resets the admin |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for online payment | Test keys only (`rzp_test_`); without them only cash on delivery works |
| `RAZORPAY_WEBHOOK_SECRET` | for the webhook | Must match the secret set in the Razorpay dashboard |
| `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY` | for image upload | From ImageKit dashboard > Developer options; without them admins can still paste an image URL |
| `GROQ_API_KEY` | for support chat | From console.groq.com; without it the chat button is hidden |
| `GROQ_MODEL` | no | Default `openai/gpt-oss-120b` |
| `SUPPORT_EMAIL` | recommended | Contact address the assistant gives customers |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | for email | Email account that sends order emails and password reset links; port 587 (default) or 465 |
| `SITE_URL` | for email | Address of the shop, used for links in emails |
| `STORE_ADDRESS`, `STORE_GSTIN` | before launch | Shown on invoices. With a valid GSTIN and an address they become tax invoices |
| `STORE_LEGAL_NAME`, `GRIEVANCE_OFFICER`, `STORE_PHONE` | before launch | Shown on the privacy policy and terms pages; the legal name is also on invoices |
| `POLICIES_APPROVED` | before launch | `yes` once the policy pages have been reviewed; removes the draft notice |
| `PORT` | no | Default 4000 |

### Deploy to Vercel (one project)
1. Import the repository; Vercel reads `vercel.json`.
2. Add the variables above and set `NODE_ENV=production` for runtime.
3. Run `npm run seed` once from your machine with the Atlas `MONGODB_URI`.

## Razorpay setup
1. In the Razorpay dashboard, switch to **Test Mode** and generate API keys. Put them in `.env` (used by both run options) or in Vercel.
2. At checkout choose **Pay online with Razorpay** and pay with a test method from Razorpay's documentation.
3. After deploying, add a webhook for the `order.paid`, `refund.processed` and `refund.failed` events pointing to `https://<your-site>/api/webhooks/razorpay`.

Flow: the server creates a Razorpay order for its own total, the browser opens Razorpay Checkout, and the server marks the order paid only after verifying the signature (or a signed webhook).

Refunds: cancelling a paid order marks it "refund due". **Refund** in Admin > Orders sends the money back through Razorpay; if Razorpay needs time, **Check refund** asks again, and the webhook updates it too. A repeated click cannot refund twice.

Unpaid orders: after 30 minutes the server asks Razorpay whether the money arrived. If not, the order is cancelled and its stock and discount code are released. If Razorpay cannot be reached, nothing changes until the next check.

## Invoices and GST
An invoice is made when an order is marked as shipped. Its number (such as `NS/26-27/00001`) runs in order within the financial year and is saved with the store's details and taxes, so it never changes. Prices include tax, so GST is worked out backwards: 5% when a piece sells for up to ₹2,500 before tax, otherwise 18%; CGST and SGST within the store's state, IGST elsewhere. Without a valid `STORE_GSTIN` invoices show no tax. Each product's HSN code can be set in Admin > Products > More options; otherwise it is guessed from the name.

## Images (ImageKit)
In Admin > Products, each product can have up to 8 pictures: choose one or more files to upload them, then reorder them or pick the main one. The main picture is used in the shop, cart and orders; the product page shows them all. The server signs a short-lived upload token, the browser sends each file straight to ImageKit's `/products` folder, and the product stores the returned URL. Images on `ik.imagekit.io` are resized on delivery to suit each page. Sample products use the local artwork in `public/img`.

## Support chat (Groq + retrieval)
For each question the server searches the policies (`server/support/policies.js`) and active products by keyword, then sends the best matches with the last few messages to Groq. Nothing is trained: policy edits apply after a restart and product changes apply at once. The assistant has no access to orders or accounts. Chats are not stored by the store, but messages are sent to Groq. **The returns, exchange and refund terms, also shown on the `/policies` page, are drafts to be confirmed by the store owner.**

## Privacy policy and terms
`/privacy` and `/terms` come from `server/legal.js`. **They show a draft notice until the details above are filled in and `POLICIES_APPROVED=yes` is set.** Have them reviewed first. Update the privacy policy whenever the store starts collecting or sharing something new.

## Tests
`npm test` runs 3 delivery-estimate tests, 1 policy-search test, 2 spelling tests, 2 banner-crop tests, 6 GST and policy-header tests and 45 API tests against a temporary MongoDB: price tampering, invalid quantities and IDs, discount rules, checkout validation, duplicate submits, overselling, stock restore, order privacy, admin authorization, status transitions, signature checks and the webhook (Razorpay, Groq and email are stubbed). `npm run test:razorpay` checks the real Razorpay test mode with your keys; it leaves one unpaid ₹1 test order in the dashboard.

## Demo codes
- `WELCOME10`: 10% off, up to ₹300
- `FLAT200`: ₹200 off orders from ₹1,500

## Architecture
```
React SPA ──/api (JSON, httpOnly session cookie)──> Express
                                                     ├─ auth.js        session, requireUser, requireAdmin
                                                     ├─ routes-shop.js catalogue, quote, orders, payment
                                                     ├─ routes-admin.js products, orders, coupons; dashboard.js figures for the dashboard
                                                     ├─ pricing.js     the only place totals are computed
                                                     ├─ inventory.js   stock and coupon changes, inside a transaction
                                                     ├─ unpaid.js, refunds.js, invoices.js, gst.js
                                                     ├─ email.js       order emails; password-reset.js reset links
                                                     ├─ images.js      ImageKit upload signatures
                                                     ├─ payments.js    Razorpay order and signature checks
                                                     └─ webhook.js     signed payment and refund events
                                                            └──> MongoDB
```

## Data model
Money is stored as integer paise.

| Collection | Fields | Relations |
|---|---|---|
| users | name, email (unique), passwordHash, role, sessionVersion, reset link hash, favourites[], cart[] | has many orders |
| products | code (unique, e.g. NS-1001), name, description, category, image (main), moreImages[], price, mrp (optional original price, display only), sizes[size, stock], hsn, lowStockAt, active | referenced by order lines |
| reviews | product, user, name, rating, comment, sample | one per user and product |
| coupons | code (unique), type, value, minSubtotal, maxDiscount, usageLimit, used, expiresAt, active | copied to orders by code |
| orders | orderNo, user, idempotencyKey, items[product, name, size, image, price, qty, lineTotal], subtotal, discount, shipping, total, couponCode, customer, paymentMethod, paymentStatus, gateway IDs, invoice, status, timeline[] | belongs to a user |

Order status: `placed → confirmed → shipped → delivered`. `placed` or `confirmed` can become `cancelled` (customers only while `placed`).

## Security decisions
- The client sends only product IDs and quantities; prices and discounts come from the database.
- Admin routes check the role from the database on the server. Registration cannot set a role.
- Customers can only read and cancel their own orders.
- Stock uses conditional updates, so the last unit cannot be sold twice.
- Placing or cancelling an order changes stock, discount code, order and cart in one transaction.
- A content security policy limits what pages may load (`server/csp.js`, repeated in `vercel.json`).
- Password reset links work once, for an hour, and sign the account out elsewhere.
- An idempotency key stops double-clicks creating two orders.
- Passwords are hashed with bcrypt; login, sign-up and password reset are rate limited through the database; writes accept JSON only.

## Assumptions
- Orders ship from Mumbai. Delivery estimates on product pages go by PIN code zone and skip Sundays, but not public holidays; the day ranges in `src/delivery.js` are assumptions, not courier data.
- Tops come in S–XXL, bottoms in waist 30–38; stock and low-stock alerts are per size.
- Prices include tax. Shipping is ₹79, free from ₹999 after discount.
- At most 10 of one product and size per order. Checkout needs an account.
- Deactivating replaces deleting, so order history stays intact.

## Known limitations
- Invoices: have an accountant check the GST rates, HSN codes and layout before using them. There are no credit notes for returned goods.
- Online payment runs in Razorpay test mode only; live keys are refused. A full payment and refund with a webhook has not been run end to end.
- Not yet run on a real Vercel deployment. There, unpaid orders are checked when someone uses a cart or the order list, not on a timer.
- Razorpay publishes no complete list of the addresses its payment window uses, so the content security policy allows `*.razorpay.com`.
- Admin passwords cannot be reset by email; use `npm run seed`.
- The policy pages stay marked as drafts until the owner's details are filled in and the text is approved.

## Screenshots
See `screenshots/`.

## AI tools used
Claude (Anthropic) wrote the initial code, tests, sample artwork and this README from the challenge brief, and ran the tests and browser walkthrough.
<!-- Add your own review and changes here before submitting. -->
