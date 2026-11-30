# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The Ikiguzi (MVEC) website: React 18 + Vite. It serves buyers, sellers (vendors), suppliers, affiliates, riders and admins. It talks to `../Mvec_backend` at `VITE_API_URL` (default `http://localhost:4000/api`). People see the name **Ikiguzi**.

## Commands

```bash
npm run dev      # Vite on :5173
npm run lint     # ESLint (0 errors expected; warnings are hook-dependency hints)
npm test         # node --test: plain-JS tests next to the code (*.test.js)
npm run build
```

## Layout

- `src/API/*.js`: one module per backend area, built on the axios `client` in `API/client.js`, which adds the token and gives errors plain words via `extractErrorMessage`.
- `src/pages/` holds the role dashboards: `VendorDashboard` (with `pages/seller/*`), `SupplierDashboard`, `AffiliateDashboard`, `RiderDashboard`, `AdminDashboard` and `AdminOps` (with `pages/admin/*`). `App.jsx` routes them behind `RequireAuth roles={...}`.
- **Loading data:** use `useLoader(key, load)` from `src/lib/useLoader.js`. It's react-query underneath (cached per key, refreshed in the background), and returns `{ data, loading, error, notFound, reload, setData }`. The key must name everything the load depends on. Older pages still load in `useEffect`. Move a page over when you touch it.
- `src/context/` holds sign-in, theme, language and the marketplace (cart, wishlist, catalog).
- **Styles:** `src/styles.css` is the older sheet (dashboards, forms). `src/site.css` loads after it and holds the shop frame (`components/Storefront.jsx`, `AuthLayout.jsx`), the home page, product cards and the palette tokens (`--site-*`: the app's teal and pink, serif titles). Put new shop styles there.
- `components/PinPicker.jsx` is the MapLibre map pin, using the free CARTO basemap. It's used for a store's pickup pin and the buyer's delivery pin. Rider delivery needs both.

## Rules

- The server decides prices, delivery fees, commission and which order step comes next. Show what it returns.
- Riders (`/delivery/*`, `RiderDashboard.jsx`): every approved rider sees open parcels their vehicle can carry from the moment the seller accepts the order, and claims one (no "go online" step). The trip page shows the blue "Claimed" card while the seller prepares it, then a green, gently pulsing "Ready for pickup" card with the 6-digit pickup code to show the seller (the board refreshes on the socket `notification` event and every 10 seconds). The rider can't mark pickup themselves; their steps are "on my way" and then the buyer's delivery code. Giving a parcel back needs a reason and is only offered before pickup. Vehicles are bicycle, motorcycle, car (no "on foot"). While online, the browser's position is sent at most every 4 s after moving 8 m, and at least every 15 s.
- **One timeline**: `components/StageTimeline.jsx` draws the server's eight-stage `timeline` (paid, accepted, preparing, prepared and packaged, ready for pickup, collected, on the way, delivered) for buyer (`OrderDetails`), seller and admin (`SellerOrderDetail`) and rider (`RiderDashboard`). Never build a different stage list; the server decides completed/current/upcoming.
- **Seller side**: buttons come from the order's `nextSteps` (accept → preparing → prepared → packaged → ready). On accept the seller picks the smallest vehicle (`SellerDeliveryPanel`, which also shows who is coming and takes the delivery person's pickup code: typing it is the collection). Sellers only type the buyer's code for parcels they carry themselves.
- **Admin is an observer**: the Deliveries page (`DeliveryTracking role="admin"`) opens on "Needs attention" if anything does, else "All", chosen once and never switched by live updates; it has no operational buttons. `AdminOrderOversight` (admin order page) shows the full history and the audited "Step in" form (reason required).
- **Notification bell**: `components/NotificationBell.jsx` (dashboards and the shop header) tilts and plays one short chime (`lib/notificationSound.js`, WebAudio, skipped until the browser allows sound) on a new notification from the socket; the mute switch is remembered in localStorage. Notifications still arrive when muted.
- **Variants:** a cart line's `id` is `"productId~variantId"` for a size or colour (`asVariantLine()` in `services/catalogApi.js`). `ProductDetails` uses `VariantPicker`; quantity is in the page, and Add to cart / Buy now are inline on wide screens but float at the bottom (`.detail-dock`, phone-sized screens only, 900 px and below, above the tab bar) so nobody has to scroll to buy, and the page is kept short on purpose (no SKU, specs grid, trust row or compare button there). Shared product bits are in `components/ProductExtras.jsx` (deal countdown, seller badges, alerts).
- **Returns:** `components/returns/ReturnRequest.jsx` (on a delivered order), `/account/returns` (buyer), and `ReturnsBoard` (seller at `/vendor/returns` and `/supplier/returns`, Ikiguzi at `/admin/returns`).
- The home page's ad showcase is `components/HeroBanner.jsx`: one framed container of live ads only (no catalog fill). One ad is a big featured card, two share the width equally, three are the normal thirds; beyond what fits (more than 3 on a computer, 2 on a tablet, 1 on a phone) it slides every 3 s with always-visible arrows, pausing on hover or keyboard focus, and loops seamlessly. With no ads it shows Ikiguzi's default welcome banner (`DefaultBanner`). Its "Advertise here" link goes to `/advertise`; keep it when redesigning the home page. `BannerAdsPanel` (on `/advertise`) is the seller's list with Edit and Delete.
- Deals live at `/deals`. `/advertise` is the "Advertise here" page. It sends signed-out visitors to log in or sign up, tells buyers that only sellers and suppliers can advertise, and lets sellers and suppliers book and pay. `components/AdBookingsReview.jsx` is the admin's approve/reject list on `/admin/advertising`. Seller documents are in `components/dashboard/SellerDocuments.jsx`.
- Sellers confirm a hand-over with the buyer's 6-digit code (`components/DeliveryTracking.jsx`) only for parcels they deliver themselves; for a rider's parcel they enter the rider's pickup code instead. They can't ship a parcel an Ikiguzi rider carries.
- **Payouts:** `components/AutoPayoutCard.jsx` ("Get paid automatically") sits on the seller, supplier, affiliate and rider payout pages.
- **Locations:** `PinPicker` with `allowGps` is on store pins (vendors and suppliers), buyer addresses and checkout. Onboarding and rider sign-up use the district list in `data/rwandaLocations.js`. New stores and products start in the category chosen at onboarding.
- **Pins:** `PinPicker searchText` shows a "Find on map" button and follows the typed street (`API/geo.js`, `/api/geo/search`) until the pin is placed by hand. `components/LocationPrompt.jsx` asks buyers, sellers, suppliers and riders once after sign-in to share their location (fills empty pins, and checkout starts from `lastPin()`).
- **Orders signed out:** `/orders` and `/orders/:id` show `FollowOrders` (phone code, `track: true`) instead of the login wall.
- **Riders:** notifications open `/delivery/offers/:id` (the `Offer` view). Riders choose several districts (`components/DistrictsPicker.jsx`). Sellers see "Deliver it myself" on a parcel no rider took (`LiveTracking`).
- **Buttons:** the one definition of `.gradient-btn`, `.outline-btn`, `.danger-btn`, `.compact-btn` and the `.table-action-btn.primary/.danger` variants is the last block of `styles.css`. Change buttons there, not page by page. `.row-actions button` (31 px icon buttons) must not restyle real buttons; that block restores them. To find buttons that spill or sit off screen, crawl the dashboards at 390 px and 1280 px with a headless browser and compare each button's box to its parent and the viewport.
