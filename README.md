# Cozy Homes – Booking Website + Owner Portal

One app, two halves:

- **Booking website** (`/`) where guests browse your homes, pick dates on a live calendar, and pay by card through Pesapal.
- **Owner portal** (`/admin`, password-protected) for running the business: calendar, bookings, inventory, bills & services, revenue reports and notifications.

Both share one data store on the server, so a booking paid on the website appears in the portal straight away, with a notification.

Built with **Next.js 16 (App Router) · TypeScript · Tailwind CSS 4**.

## Run it

```bash
npm install
cp .env.example .env.local   # optional on your own computer, required online
npm run dev                  # website: http://localhost:3000   portal: http://localhost:3000/admin
# or for production
npm run build && npm start
```

The app starts with your real home, **Cozy Haven 01** (Dodoma): 13 photos, description, amenities and arrival details, and no bookings yet. Its nightly price starts at 0, which shows **Price on request** and blocks card bookings until you set a price in **Portal → Properties → Edit**.

To explore with sample data (3 made-up homes and a year of bookings), use **Settings → Load demo data to explore**. **Settings → Start fresh with my homes** brings you back to just your own homes. If you ran an earlier version and still see the demo homes, click that button.

Your homes' starting details live in `src/lib/homes.ts`, and their photos are in `public/homes/<home>/`. Photos you upload later through the portal are stored in `data/uploads/`.

On your own computer, with no `ADMIN_PASSWORD` set, the portal is open and card payments run in **test mode** (a simulator, no real money). Both of these switch off automatically in production.

## The booking website

| Page | What guests do |
|---|---|
| **Home** `/` | See all listed homes and search by dates and guests. Homes that are free show the total price for the stay. |
| **Home page** `/stays/[name]` | Photos, description, amenities, house rules, cancellation policy, and a live availability calendar (booked nights are crossed out). The price panel works out nights × rate + cleaning fee. |
| **Checkout** `/book/[name]` | Guest details and agreement to the rules. Then **Pay by card** sends them to Pesapal's secure card page. |
| **Confirmation** `/book/confirmation` | Booking reference, dates, amount paid, and the home's **arrival details**, which are only shown after payment. It updates by itself while a payment is confirming, and offers **Try paying again** if a card was declined. |

**How a booking flows**

1. When the guest clicks **Pay by card**, the server re-checks price and availability itself (it never trusts the browser) and **holds the dates** for 30 minutes (you can change this in Settings). If the guest goes back before paying (browser Back, **Cancel** on Pesapal's page, or **Change dates**), their own hold doesn't block them: paying again replaces it, and the old one shows in the portal as *Not paid – hold released*. A guest who has already paid and goes back is shown their booking, not a second payment.
2. The guest pays on Pesapal. Pesapal notifies the site, and the site asks Pesapal for the real result before marking anything paid.
3. On success, the booking becomes **Confirmed** with amount paid, card type and Pesapal code. The portal shows a **New website booking** notification. If email is set up, the guest gets a confirmation and you get an alert.
4. If the guest doesn't pay in time, the hold is released and the dates reopen. You get an **Unpaid booking released** note with their phone number, so you can follow up.
5. In the rare case a payment lands after the hold ended *and* someone else has booked those nights, the booking is flagged **Paid, but dates clash** so you can move the guest or refund them.

**What you manage in the portal**
- **Properties → Edit → Website listing**: show or hide each home, upload photos (the first one is the cover), headline, description, amenities, minimum nights, house rules, arrival details.
- **Settings → Booking website**: pause online booking, home-page headline and intro, contact phone/WhatsApp/email, cancellation policy, hold time, card fee %.
- Website bookings appear everywhere else in the portal: calendar, bookings (with their `CH-XXXXXX` reference and payment status), reports (channel **Website**).

## Lipa Namba and bank transfer (no Pesapal needed)

Guests can pay by mobile money (Lipa Namba) or bank transfer, and you confirm each payment yourself. Use it on its own while you wait for Pesapal, or alongside card payments afterwards.

**Set up:** Portal → **Settings → Lipa Namba and bank transfer** → tick *Let guests pay by Lipa Namba or bank transfer* → **Add Lipa Namba** / **Add bank account** with the number and the registered name guests will see. Choose how many hours to hold unpaid dates (24 by default).

**How it works**
1. The guest books, picks *Lipa Namba or bank transfer*, and their dates are held. Their booking page shows the amount, your payment details (with copy buttons) and their booking reference.
2. After paying, they enter the transaction code from their SMS or bank receipt. You get a **Check payment** notification, and their dates stay held until you decide, even past the hold time.
3. Check your Lipa Namba or bank statement, open the booking and press **Mark as paid**. The booking is confirmed and the guest's page shows their arrival details (and they get an email, if email is set up). If nothing arrived, press **Not received** to release the dates.
4. If a guest neither pays nor sends a code in time, the dates open up again, as with card holds. A guest who paid late can still send their code: if the dates are free they're held again for you to confirm; if someone else booked them meanwhile, you're told to move or refund them.

No card fee is recorded on these bookings. Refunds are sent back from your own Lipa Namba or bank account.

## Card payments with Pesapal

Stripe doesn't accept businesses based in Tanzania. Pesapal does, and it takes Visa and Mastercard. You can also switch on M-Pesa, Airtel Money and Mixx by Yas later from your Pesapal dashboard, with no code changes.

1. Open a merchant account at <https://www.pesapal.com> (business registration documents are needed for live payments).
2. From the Pesapal dashboard, copy your **Consumer Key** and **Consumer Secret** into `.env.local`:
   ```
   PESAPAL_CONSUMER_KEY=...
   PESAPAL_CONSUMER_SECRET=...
   PESAPAL_ENV=sandbox      # test with Pesapal's test cards first
   PUBLIC_BASE_URL=https://www.yourdomain.com
   ```
3. Restart. **Settings → Payments and email** should show *Pesapal sandbox*, **Pesapal keys: Accepted by Pesapal** and **Payment notifications: Public address**. If either is red, the line under it says what to fix. Then make a test booking with a Pesapal test card.
4. When it works, change `PESAPAL_ENV=live`, put in your **live** keys and restart.

The payment-notification address (`/api/payments/pesapal/ipn`) is registered with Pesapal automatically. **Pesapal refuses local addresses** like `http://localhost:3000`, so with real Pesapal keys, card payments only start once `PUBLIC_BASE_URL` is your public https address. Card numbers never touch your server.

**Trying Pesapal before your site is online.** On your own computer, the built-in test mode (no Pesapal keys) is the easiest way to try the whole flow. To try Pesapal's own sandbox page locally anyway, you can use Pesapal's public demo keys (in their developer docs) and register a notification address once through Pesapal's [sandbox IPN form](https://cybqa.pesapal.com/PesapalIframe/PesapalIframe3/IpnRegistration), then put the id it gives you in `PESAPAL_IPN_ID`. Pesapal can't reach your computer, so the confirmation page asks Pesapal for the result itself when the guest comes back.

**What protects you from payment mistakes**
- The price is worked out on the server and sent to Pesapal; the guest can't change it. If Pesapal ever reports a different amount or currency, the booking is **not** confirmed: you get a *Payment amount doesn't match* notification and the guest is told you'll be in touch.
- Before an unpaid hold is released, the server asks Pesapal whether it was paid after all, in case a notification got lost while your server was restarting.
- A declined card can be retried on Pesapal's page; the confirmation page re-checks with Pesapal when the guest comes back, so a successful retry isn't shown as declined.

**Refunds** are made from the Pesapal dashboard. Then set the booking to *Cancelled* in the portal.

## Emails (optional)

Add any SMTP account to `.env.local` (see `.env.example`). Gmail works with an **App Password**. Guests then get a confirmation with arrival details, and you get an email for each new website booking (to *Settings → Send new-booking alerts to*).

## Going online: checklist

- [ ] `ADMIN_PASSWORD` (12+ characters) and `SESSION_SECRET` (32+ random characters) set. In production the portal stays locked without them. Changing `ADMIN_PASSWORD` signs out every device.
- [ ] `PUBLIC_BASE_URL` set to your real address, served over **https**. In production, online booking stays off until it is set (links in guest emails are only ever built from it).
- [ ] `PAYMENT_PROVIDER=test` is **not** needed or honoured in production: the payment simulator is always off there
- [ ] Pesapal keys in, tested on sandbox, then switched to `live`
- [ ] Real photos, descriptions and arrival details for each home
- [ ] Contact details and cancellation policy in **Settings → Booking website**
- [ ] Demo data cleared
- [ ] The `data/` folder is on persistent disk and **backed up** (it holds every booking and photo)

**Where to host:** any server that runs Node.js and keeps files, e.g. a small VPS (DigitalOcean, Hetzner, a local Tanzanian host) or Railway/Render with a persistent volume. **Vercel and Netlify won't work as-is**, because they don't keep files between requests. To use them, swap the data store for a database (see below).

## Portal pages

| Page | What it does |
|---|---|
| **Dashboard** | This month's revenue, expenses, profit, occupancy; today's check-ins / check-outs / in-house guests; next 7 days; bills due; low stock; balances to collect |
| **Calendar** | Timeline of every property × day (bars run check-in afternoon → check-out morning). Click an empty day to book, a bar to edit. "Check-in / out list" view shows each day's arrivals and departures with times |
| **Bookings** | Searchable list, filters (status, channel, upcoming/in-house/past), one-click Check in / Check out, payment balance tracking, CSV export. Double-bookings are blocked |
| **Properties** | Cards per home: current guest, occupancy, YTD revenue & profit, stock alerts |
| **Inventory** | Stock per property with +/− buttons, minimum levels, condition, value; downloadable shopping list |
| **Bills & Services** | Utilities, cleaning, repairs etc. by month; overdue / due-soon status; "Mark paid" auto-creates the next recurring bill; spend by category |
| **Revenue & Reports** | Any period (month, 3m, YTD, 12m, custom): net revenue, expenses, profit, occupancy, ADR, RevPAR; monthly charts; P&L by property; revenue by channel; CSV export & print |
| **Notifications** | New website bookings, failed or abandoned payments, Gmail booking emails, and alerts from your schedule, bills and stock |
| **Settings** | Business name, currency (TZS default), booking-website text and contact details, payment/email status, backup / restore, sign out |

The **property switcher** in the top bar filters every page to one property or shows all.

## Notifications (bell icon + Notifications page)

Two kinds of notifications land in one inbox:

1. **Portal alerts**, worked out from your own data: check-ins and check-outs today, arrivals tomorrow, unpaid balances for guests arriving soon, overdue bills and bills due within 3 days, and low stock.
2. **Gmail**: booking emails from Airbnb, Booking.com and VRBO (new bookings, requests, date changes, cancellations, guest messages, payouts and reviews), plus bills and invoices. Each one is read and turned into a card:
   - **Create booking** opens the booking form already filled with the guest, dates, guests, channel and property. The reference number is saved, so the same email shows "Already in portal" next time.
   - **Cancel in portal** and **Update dates** apply a cancellation or date-change email to the matching booking.
   - **Add bill** opens a bill with the provider, amount, due date and a guessed category (TANESCO/LUKU → Electricity, water authorities → Water, ISPs → Internet…).
   - **Open in Gmail** opens the original email so you can reply to the guest.

Gmail syncs every 10 minutes while the portal is open, or whenever you press **Sync Gmail**. You can also turn on desktop pop-up alerts. Use **Preview with sample emails** to see how it works before connecting.

### Gmail setup (one time, about 10 minutes)

1. Go to <https://console.cloud.google.com/> → create a project (e.g. "Cozy Homes").
2. **APIs & Services → Library** → search **Gmail API** → **Enable**.
3. **APIs & Services → OAuth consent screen** → User type **External** → fill in app name and your email → on **Scopes** add `.../auth/gmail.readonly` → on **Test users** add the Gmail address that receives your booking emails.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application** → under **Authorized redirect URIs** add
   `http://localhost:3000/api/gmail/callback`
   (and later your live address, e.g. `https://portal.yourdomain.com/api/gmail/callback`).
5. Copy `.env.example` to `.env.local` and fill in:
   ```
   GOOGLE_CLIENT_ID=…apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=…
   SESSION_SECRET=<long random string>
   ```
   Generate a secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
6. Restart the app → **Notifications → Connect Gmail** → choose your account → approve.

While the Google app is in "Testing" mode, Google asks you to reconnect about every 7 days. To stop that, publish the app on the consent screen. Google may then ask you to verify the app, because Gmail access is a restricted scope.

**Privacy & security**
- Access is **read-only**. The portal cannot send, delete or change email.
- Only emails matching booking platforms and bill keywords from the last 7–90 days (you choose) are read.
- Your Google token is kept in an encrypted, httpOnly cookie, so page scripts can't read it. Email content goes from Google to your own server, then to your browser, and nowhere else.
- Use **Disconnect** to revoke access at any time. You can also remove it at <https://myaccount.google.com/permissions>.

**Your utility emails come from other addresses?** Add them under **Extra bill senders** on the Notifications page, e.g. `billing@tanesco.co.tz, dawasa.go.tz`.

## How the numbers work

- **Revenue** is counted per night stayed (a stay across month-end is split between months), net of platform commission. Cancelled bookings are excluded.
- **Expenses** are counted by due date.
- **Occupancy** = booked nights ÷ available nights of active properties. **ADR** = gross ÷ booked nights. **RevPAR** = net revenue ÷ available nights.

## Data storage

All data (homes, bookings, guests, bills, stock) is kept in one file, `data/cozy-homes.json`, and uploaded photos are in `data/uploads/`. Writes are queued and atomic, so a website booking and a portal edit arriving at the same moment never overwrite each other. The portal checks for changes every 15 seconds.

Use **Settings → Download backup** regularly, and back up the `data/` folder on the server.

**Upgrading from the earlier version?** It kept data in your browser. Open **Settings** in the same browser and click **Import to server**.

**Moving to a database later** (Postgres, Supabase…): re-implement `readStore` and `mutate` in `src/lib/server/store.ts`. Nothing else needs to change.

## Project structure

```
src/
  proxy.ts             keeps /admin and admin APIs behind the owner login
  app/
    (site)/            public website: home, /stays/[slug], /book/[slug], /book/confirmation, /pay/test
    admin/(portal)/    owner portal pages (dashboard, calendar, bookings, properties, …)
    admin/login/       portal sign-in
    api/public/        availability + create/retry booking (public)
    api/payments/      Pesapal payment notifications, test-mode simulator
    api/admin/         portal data, edits, photo upload, login (owner only)
  components/
    site/              website components (calendar picker, booking panel, checkout)
    AppShell.tsx       sidebar, top bar, property switcher
    forms.tsx          booking / property / inventory / bill forms (modals)
    charts.tsx         lightweight SVG charts (no chart library)
    ui.tsx             buttons, cards, inputs, table, modal, badges
    notifications-ui.tsx  bell dropdown + notification cards with actions
  app/api/gmail/       Google sign-in, sync, status and disconnect routes (server only)
  lib/
    email-parser.ts    turns Airbnb / Booking.com / VRBO / bill emails into structured data
    notifications.tsx  notification state, portal alerts, Gmail sync
    server/gmail.ts    Google OAuth + Gmail API + encrypted session cookie
    types.ts           data model
    store.tsx          portal state, synced with the server
    pricing.ts         price + availability rules shared by website and server
    server/store.ts    the data store (JSON file; swap for a DB here)
    server/booking.ts  website booking engine: holds, payment results, emails
    server/payments.ts Pesapal API 3.0 + test-mode provider
    server/auth.ts     owner login
    metrics.ts         revenue, occupancy, P&L calculations
    dates.ts           timezone-safe date helpers
    seed.ts            demo data
```

## Ideas for next steps

- Mobile money (M-Pesa, Airtel Money, Mixx by Yas): switch them on in your Pesapal dashboard, no code needed
- Seasonal and weekend pricing, discounts for longer stays
- iCal sync with Airbnb / Booking.com, so all calendars block each other automatically
- Staff logins (cleaners see only their schedule)
- WhatsApp/SMS alerts for new bookings and check-in instructions to guests
- Swahili version of the website
