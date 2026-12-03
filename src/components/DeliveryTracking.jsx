import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon";
import Pagination from "./Pagination";
import { ordersApi } from "../API/orders";
import { payoutsApi } from "../API/payouts";
import { wholesaleApi } from "../API/wholesale";
import { extractErrorMessage } from "../API/client";
import { useAuth } from "../context/AuthContext";
import { money } from "../utils/format";
import { confirmStep, stepLabelFor } from "../pages/seller/shared";
import ProductImage from "./ProductImage";
import { getSocket } from "../services/socket";
import DeliveryOptions from "./DeliveryOptions";

const dateDMY = (d) => (d ? new Date(d).toLocaleDateString("en-GB") : "—");
const titleCase = (s) => String(s || "").toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const nameOf = (u, fallback) => u?.companyName || u?.Fullname || u?.fullName || u?.name || fallback;
const idOf = (x) => String(x?._id || x?.id || x || "");

// Fulfilment steps. The last one is reached only with the buyer's 6-digit
// delivery code, which also releases the held payment.
const RETAIL_STEPS = ["CONFIRMED", "PROCESSING", "READY_FOR_SHIPMENT", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];
const RETAIL_ALIAS = { PENDING: -1, COMPLETED: 5 };
// Pickup orders are never shipped: the buyer collects them from the store.
const PICKUP_STEPS = ["CONFIRMED", "PROCESSING", "READY_FOR_SHIPMENT", "DELIVERED"];
const PICKUP_ALIAS = { PENDING: -1, COMPLETED: 3 };
const PICKUP_LABEL = { READY_FOR_SHIPMENT: "Ready for pickup", DELIVERED: "Collected" };
const WHOLESALE_STEPS = ["PENDING_PAYMENT", "ESCROW_HELD", "SHIPPED", "DELIVERED", "CONFIRMED_RELEASED"];
const STEP_LABEL = { CONFIRMED: "Paid", PROCESSING: "Preparing", READY_FOR_SHIPMENT: "Packed", OUT_FOR_DELIVERY: "On the way", PENDING_PAYMENT: "Unpaid", ESCROW_HELD: "Paid", CONFIRMED_RELEASED: "Settled" };
const TIMELINE_SHORT = { PAID: "Paid", ACCEPTED: "Accepted", PREPARING: "Preparing", PACKAGED: "Packaged", READY: "Ready", COLLECTED: "Collected", ON_THE_WAY: "On the way", DELIVERED: "Delivered" };
const CLOSED = ["CANCELLED", "RETURNED", "REFUNDED", "FAILED", "DISPUTED"];
const DONE = ["DELIVERED", "COMPLETED", "CONFIRMED_RELEASED"];

const isCod = (o) => o.paymentMethod === "CASH_ON_DELIVERY" && o.paymentStatus !== "PAID";

// Where the seller's money stands for a retail order.
function retailSettlement(o) {
  if (CLOSED.includes(o.orderStatus) || o.paymentStatus === "DISPUTED") return { label: titleCase(o.paymentStatus === "DISPUTED" ? "DISPUTED" : o.orderStatus), tone: "danger", hint: "Not settled" };
  if (isCod(o)) return { label: "Cash on delivery", tone: "warning", hint: "Collect from the buyer" };
  if (o.paidOffline) return { label: "Paid offline", tone: "active", hint: "Settled outside Ikiguzi" };
  if (o.paymentStatus !== "PAID") return { label: "Awaiting payment", tone: "warning", hint: "Not yet paid" };
  if (DONE.includes(o.orderStatus)) return { label: "Released", tone: "active", hint: "Added to the seller's balance" };
  return { label: "Held by Ikiguzi", tone: "pending", hint: "Released after delivery" };
}

function normalizeRetail(o, role, userId) {
  const mine = role === "vendor" ? (o.items || []).filter((i) => idOf(i.vendor) === String(userId)) : o.items || [];
  const items = mine.length ? mine : o.items || [];
  const first = items[0];
  const parcel = (o.shippingBreakdown || [])[0];
  const address = o.shippingAddress || {};
  const payable = o.paymentStatus === "PAID" || (o.paymentMethod === "CASH_ON_DELIVERY" && o.paymentStatus === "PENDING" && o.orderStatus !== "PENDING");
  const closed = CLOSED.includes(o.orderStatus) || o.paymentStatus === "DISPUTED";
  const done = DONE.includes(o.orderStatus);
  const handedOver = role === "vendor" && (o.deliveredVendors || []).map(String).includes(String(userId));
  const active = payable && !closed && !done;
  const pickup = o.shippingMethod === "PICKUP";
  // Why an admin should look at this order now (empty when all is well).
  const daysSince = (d) => (d ? (Date.now() - new Date(d).getTime()) / 86400000 : 0);
  const deliveries = o.deliveries || [];
  const minutesSince = (d) => (d ? (Date.now() - new Date(d).getTime()) / 60000 : 0);
  const attention = !active ? "" :
    deliveries.some((d) => d.settlementStatus === "FAILED") ? "Delivered, but the payment settlement failed (it is retried automatically)" :
    deliveries.some((d) => d.pickupCodeLocked) ? "Pickup code locked after wrong tries: Ikiguzi must confirm the collection" :
    o.acceptedAt && deliveries.length > 0 && deliveries.every((d) => d.status === "READY_FOR_PICKUP") && minutesSince(o.acceptedAt) > 30 ? `No delivery person has claimed it for ${Math.floor(minutesSince(o.acceptedAt))} minutes` :
    ["SHIPPED", "OUT_FOR_DELIVERY"].includes(o.orderStatus) && daysSince(o.shippedAt || o.updatedAt) > 2 ? `On the way for ${Math.floor(daysSince(o.shippedAt || o.updatedAt))} days without the buyer's code` :
    !pickup && ["CONFIRMED", "PROCESSING", "READY_FOR_SHIPMENT"].includes(o.orderStatus) && daysSince(o.paidAt || o.createdAt) > 3 ? `Paid ${Math.floor(daysSince(o.paidAt || o.createdAt))} days ago and not shipped` :
    pickup && o.orderStatus === "READY_FOR_SHIPMENT" && daysSince(o.updatedAt) > 7 ? `Ready for pickup for ${Math.floor(daysSince(o.updatedAt))} days, not collected` : "";
  const steps = pickup ? PICKUP_STEPS : RETAIL_STEPS;
  // The server says which step comes next for the seller; an admin is shown none (they observe).
  const sellerNext = (o.nextSteps || []).find((st) => st !== "CANCELLED" && st !== "DELIVERED");
  const next = role === "vendor" && sellerNext ? [sellerNext, stepLabelFor(o, sellerNext)] : null;
  const riderCarries = (o.shippingBreakdown || []).some((p) => p.method === "RIDER");
  const rider = deliveries.find((d) => d.rider)?.rider;
  return {
    raw: o,
    pickup,
    attention,
    deliveries,
    riderCarries,
    riderName: rider?.name || "",
    vehicle: deliveries[0]?.minVehicleLabel || "",
    image: first?.image || "",
    deliveredBy: o.deliveredBy?.label || "",
    deliveryStatus: deliveries.length ? deliveries.map((d) => titleCase(d.stage || d.status)).join(", ") : pickup ? "Buyer collects" : (o.shippingBreakdown || [])[0]?.method === "RIDER" ? "Waiting for the seller to accept" : "Seller delivers",
    id: idOf(o),
    number: o.orderNumber,
    title: first ? `${first.quantity} × ${first.name}${items.length > 1 ? ` +${items.length - 1} more` : ""}` : "Order",
    sellers: [...new Set((o.items || []).map((i) => nameOf(i.vendor, "")).filter(Boolean))].join(", "),
    party: o.recipient?.name || o.customer?.name || nameOf(o.user, "Buyer"),
    phone: o.recipient?.phone || o.customer?.phone || o.user?.phone,
    place: pickup ? "Buyer collects from the store" : [address.street, address.sector, address.district || address.city, address.province].filter(Boolean).join(", "),
    eta: parcel?.eta,
    method: titleCase(o.shippingMethod || o.deliveryMethod || "STANDARD"),
    amount: role === "vendor" ? (o.vendorSubtotal || 0) + (o.vendorShippingFee || 0) : o.totalAmount,
    status: o.orderStatus,
    date: o.createdAt,
    steps,
    step: (pickup ? PICKUP_ALIAS : RETAIL_ALIAS)[o.orderStatus] ?? steps.indexOf(o.orderStatus),
    settlement: retailSettlement(o),
    closed,
    done,
    handedOver,
    // Unpaid online orders are not deliveries yet.
    relevant: payable || closed || done,
    held: o.paymentStatus === "PAID" && !o.paidOffline && active,
    link: role === "vendor" ? `/vendor/orders/${idOf(o)}` : role === "admin" ? `/admin/orders/${idOf(o)}` : null,
    next: active && !handedOver && role === "vendor" ? next : null,
    // Only the seller types the buyer's code, and only for parcels it carries itself (a delivery person types it for theirs).
    canConfirm: active && !handedOver && role === "vendor" && !riderCarries,
  };
}

function normalizeWholesale(o) {
  const done = o.status === "CONFIRMED_RELEASED";
  const held = ["ESCROW_HELD", "SHIPPED", "DELIVERED"].includes(o.status);
  return {
    raw: o,
    id: idOf(o),
    number: o.orderNumber,
    title: `${o.items?.[0]?.productName || "Wholesale order"}${o.items?.length > 1 ? ` +${o.items.length - 1} more` : ""}`,
    party: nameOf(o.vendor, "Vendor"),
    amount: o.totalAmount,
    status: o.status,
    date: o.createdAt,
    steps: WHOLESALE_STEPS,
    step: WHOLESALE_STEPS.indexOf(o.status),
    settlement: done ? { label: "Released", tone: "active", hint: "Added to your balance" }
      : held ? { label: "Held in escrow", tone: "pending", hint: "Released when the vendor confirms" }
      : CLOSED.includes(o.status) ? { label: titleCase(o.status), tone: "danger", hint: "Not settled" }
      : { label: "Awaiting payment", tone: "warning", hint: "Vendor has not paid yet" },
    closed: CLOSED.includes(o.status),
    done,
    held,
    relevant: true,
    canShip: o.status === "ESCROW_HELD",
  };
}

const COPY = {
  vendor: ["Delivery & settlement", "Move each paid order to the buyer, then confirm with the buyer's 6-digit code to release your money."],
  supplier: ["Delivery & settlement", "Ship paid wholesale orders. Funds are released when the vendor confirms receipt."],
  admin: ["Orders & deliveries", "Watch every order from payment to delivery. Sellers prepare and hand over, delivery people collect and deliver, and codes confirm each step. Open an order to see its full history; Ikiguzi steps in only for exceptions, with a recorded reason."],
};

export default function DeliveryTracking({ role = "vendor", initialTab = "active" }) {
  const { user } = useAuth();
  const wholesale = role === "supplier";
  const [orders, setOrders] = useState([]);
  const [balance, setBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  // Admins open on "Needs attention" when something does, else on "All". That is chosen once,
  // when the page first loads; live updates only change the counts, never the tab they're on.
  const [tab, setTab] = useState(role === "admin" ? "all" : initialTab);
  const tabChosen = useRef(role !== "admin");
  const [page, setPage] = useState(1);
  const [codes, setCodes] = useState({});
  const [busyId, setBusyId] = useState("");
  const [feedback, setFeedback] = useState({});
  const perPage = 6;

  const load = () => {
    const request = wholesale ? wholesaleApi.getMine()
      : role === "vendor" ? ordersApi.getVendorOrders()
      : ordersApi.getAll();
    return request
      .then((res) => {
        const list = res.orders || res.data || [];
        const rows = list.map((o) => (wholesale ? normalizeWholesale(o) : normalizeRetail(o, role, user?.id)));
        setOrders(rows);
        if (!tabChosen.current) {
          tabChosen.current = true;
          setTab(rows.some((o) => o.relevant && o.attention) ? "attention" : "all");
        }
        setError("");
      })
      .catch((err) => setError(extractErrorMessage(err, "We could not load your deliveries. Refresh the page to try again.")))
      .finally(() => setLoading(false));
  };
  // Live: new orders and every delivery step arrive as notifications; a slow poll covers a dropped socket.
  // Reloading keeps whatever tab, search and page the person is on.
  useEffect(() => {
    if (wholesale) return undefined;
    const again = () => { load(); };
    const socket = getSocket();
    socket?.on("notification", again);
    const timer = setInterval(again, 30000);
    return () => { socket?.off("notification", again); clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, user?.id, wholesale]);
  useEffect(() => {
    load();
    if (role === "vendor") payoutsApi.getBalance().then((res) => setBalance(res.balance || null)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, user?.id]);

  const relevant = useMemo(() => orders.filter((o) => o.relevant), [orders]);
  const counts = useMemo(() => ({
    attention: relevant.filter((o) => o.attention).length,
    active: relevant.filter((o) => !o.done && !o.closed).length,
    done: relevant.filter((o) => o.done).length,
    all: relevant.length,
  }), [relevant]);
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return relevant
      .filter((o) => (tab === "attention" ? Boolean(o.attention) : tab === "active" ? !o.done && !o.closed : tab === "done" ? o.done : true))
      .filter((o) => !term || `${o.number} ${o.title} ${o.party} ${o.phone || ""} ${o.place || ""}`.toLowerCase().includes(term));
  }, [relevant, tab, q]);
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / perPage)));
  const shown = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  const heldTotal = relevant.filter((o) => o.held).reduce((n, o) => n + (Number(o.amount) || 0), 0);
  const releasedTotal = relevant.filter((o) => o.done && o.settlement.label === "Released").reduce((n, o) => n + (Number(o.amount) || 0), 0);

  const say = (id, ok, text) => setFeedback((f) => ({ ...f, [id]: { ok, text } }));

  // Run an action for one card and show its result on that card.
  const act = async (o, fn, fallbackDone) => {
    setBusyId(o.id);
    say(o.id, true, "");
    try {
      const res = await fn();
      say(o.id, true, res?.message || fallbackDone);
      await load();
    } catch (err) {
      say(o.id, false, extractErrorMessage(err));
    } finally {
      setBusyId("");
    }
  };

  const advance = (o, status) => confirmStep(o, status) && act(o, () => ordersApi.updateVendorOrderStatus({ orderId: o.id, status }), "Updated. The buyer has been notified.");
  const confirm = (o) => {
    const code = (codes[o.id] || "").trim();
    if (code.length !== 6) return;
    setCodes((c) => ({ ...c, [o.id]: "" }));
    return act(o, () => ordersApi.confirmDelivery(o.id, code), `${o.number} delivered. The payment is released.`);
  };
  const ship = (o) => act(o, () => wholesaleApi.markShipped(o.id), `${o.number} marked as shipped.`);

  if (loading) return <div className="empty-state"><h3>Loading deliveries…</h3></div>;
  const [title, desc] = COPY[role] || COPY.vendor;

  return <>
    <div className="dash-page-head">
      <div><span className="eyebrow">DELIVERY &amp; SETTLEMENT</span><h1>{title}</h1><p>{desc}</p></div>
      <button type="button" className="outline-btn" onClick={() => { setLoading(true); load(); }}>Refresh</button>
    </div>
    {error && <div className="form-alert error" role="alert">{error}</div>}
    {role === "vendor" && <DeliveryOptions onChanged={load} />}

    <div className="metric-grid">
      <div className="metric"><div className="metric-icon"><Icon name="box" /></div><div><span>In progress</span><strong>{counts.active}</strong><small>{wholesale ? "Wholesale orders" : "Parcels on the way"}</small></div></div>
      <div className="metric"><div className="metric-icon"><Icon name="shield" /></div><div><span>Held until delivery</span><strong>{money(heldTotal)}</strong><small>Protected by Ikiguzi</small></div></div>
      {role === "vendor" && balance
        ? <>
            <div className="metric"><div className="metric-icon"><Icon name="wallet" /></div><div><span>Available balance</span><strong>{money(balance.availableBalance)}</strong><small><Link to="/vendor/payouts">Withdraw →</Link></small></div></div>
            <div className="metric"><div className="metric-icon"><Icon name="chart" /></div><div><span>Total earned</span><strong>{money(balance.totalEarned)}</strong><small>{money(balance.pendingBalance)} pending</small></div></div>
          </>
        : <>
            <div className="metric"><div className="metric-icon"><Icon name="check" /></div><div><span>Delivered</span><strong>{counts.done}</strong><small>Completed orders</small></div></div>
            <div className="metric"><div className="metric-icon"><Icon name="wallet" /></div><div><span>Released</span><strong>{money(releasedTotal)}</strong><small>Settled after delivery</small></div></div>
          </>}
    </div>

    <div className="dlv-howto">
      {(wholesale
        ? [["shield", "Vendor pays", "Funds are locked in escrow."], ["box", "You ship", "Mark the order as shipped."], ["check", "Vendor confirms", "Payment is released to you."]]
        : [["shield", "Buyer pays", "Ikiguzi holds the money."], ["box", "Parcel delivered", "The buyer shares their 6-digit code."], ["wallet", "Funds released", "The amount moves to the seller's balance."]]
      ).map(([icon, t, d], i) => <div key={t}><span>{i + 1}</span><Icon name={icon} size={18} /><div><b>{t}</b><small>{d}</small></div></div>)}
    </div>
    {!wholesale && <div className="verified-box settlement-banner"><b>🔒 Protected funds</b><p>Only enter the buyer's code once they have the items in hand. Never accept the code over the phone before delivery.</p></div>}

    <div className="data-card">
      <div className="dlv-toolbar">
        <div className="dlv-tabs" role="tablist">
          {[...(role === "admin" ? [["attention", "Needs attention"]] : []), ["active", "In progress"], ["done", "Delivered"], ["all", "All"]].map(([k, l]) =>
            <button type="button" role="tab" aria-selected={tab === k} key={k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setPage(1); }}>{l}<em>{counts[k]}</em></button>)}
        </div>
        <div className="dash-filter"><Icon name="search" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search deliveries" placeholder={wholesale ? "Search order, vendor or product…" : "Search order, buyer, product or place…"} /></div>
      </div>

      {!shown.length && <div className="empty-state">
        <h3>{q ? "No deliveries match your search" : tab === "attention" ? "Nothing needs your attention" : tab === "done" ? "Nothing delivered yet" : "No deliveries in progress"}</h3>
        <p>{wholesale ? "Paid wholesale orders you need to ship will appear here." : "Paid orders appear here as they move towards the buyer."}</p>
      </div>}

      {shown.map((o) => {
        const note = feedback[o.id];
        const busy = busyId === o.id;
        return <div className={"dlv-card" + (o.closed ? " closed" : "")} key={o.id}>
          <div className="dlv-card-head">
            <div className="dlv-card-main">
              <b>{o.link ? <Link to={o.link}>{o.number}</Link> : o.number}</b>
              <span>{o.title}</span>
              <small>{o.party}{o.phone ? ` · ${o.phone}` : ""} · {dateDMY(o.date)}</small>
              {o.place && <small>Deliver to: {o.place}</small>}
              {o.sellers && role !== "vendor" && <small>Seller: {o.sellers}</small>}
              {o.deliveredBy && !wholesale && <small>Delivery: {o.deliveredBy}</small>}
            </div>
            <div className="dlv-money">
              <strong>{money(o.amount)}</strong>
              <em className={`status ${o.settlement.tone}`}>{o.settlement.label}</em>
              <small>{o.settlement.hint}</small>
            </div>
          </div>

          {o.attention && <div className="form-alert error dlv-attention">{o.attention}</div>}
          {o.closed
            ? <p className="tiny dlv-closed-note">This order is {titleCase(o.raw.paymentStatus === "DISPUTED" ? "DISPUTED" : o.status).toLowerCase()} and will not be delivered{o.raw.paymentStatus === "DISPUTED" ? " until Ikiguzi resolves the dispute" : ""}.</p>
            : o.raw.timeline?.length
              // Every retail order shows the same eight stages; only their state differs.
              ? <ol className="dlv-steps" style={{ "--steps": 8 }}>
                  {o.raw.timeline.map((t, i) => <li key={t.key} className={t.state === "completed" ? "done" : t.state === "current" ? "now" : ""} title={t.at ? new Date(t.at).toLocaleString("en-GB") : undefined}>
                    <i>{t.state === "completed" ? <Icon name="check" size={12} /> : i + 1}</i>
                    <small>{TIMELINE_SHORT[t.key] || t.label}</small>
                  </li>)}
                </ol>
              : <ol className="dlv-steps" style={{ "--steps": o.steps.length }}>
                {o.steps.map((s, i) => <li key={s} className={i < o.step || (o.done && i === o.step) ? "done" : i === o.step ? "now" : ""}>
                  <i>{i < o.step || (o.done && i === o.step) ? <Icon name="check" size={12} /> : i + 1}</i>
                  <small>{(o.pickup && PICKUP_LABEL[s]) || STEP_LABEL[s] || titleCase(s)}</small>
                </li>)}
              </ol>}

          {!o.closed && (o.eta || (!wholesale && o.method)) && <div className="dlv-meta">
            {!wholesale && <span><Icon name="box" size={14} />{o.method}</span>}
            {o.eta && <span><Icon name="bell" size={14} />Promised: {o.eta}</span>}
          </div>}

          {role === "admin" && !wholesale && <dl className="dlv-oversight">
            <div><dt>Product</dt><dd>{o.image && <ProductImage src={o.image} alt="" />}{o.title}</dd></div>
            <div><dt>Buyer</dt><dd>{o.party}</dd></div>
            <div><dt>Vendor</dt><dd>{o.sellers || "—"}</dd></div>
            <div><dt>Delivered by</dt><dd>{o.deliveredBy || "—"}</dd></div>
            <div><dt>Delivery person</dt><dd>{o.riderName || (o.deliveries.length ? "Not claimed yet" : "—")}</dd></div>
            <div><dt>Delivery status</dt><dd>{o.deliveryStatus}</dd></div>
            <div><dt>Vehicle needed</dt><dd>{o.vehicle || "—"}</dd></div>
            <div><dt>Payment</dt><dd>{titleCase(o.raw.paymentStatus)}</dd></div>
            <div><dt>Placed</dt><dd>{o.raw.createdAt ? new Date(o.raw.createdAt).toLocaleString("en-GB") : "—"}</dd></div>
            {o.raw.paidAt && <div><dt>Paid</dt><dd>{new Date(o.raw.paidAt).toLocaleString("en-GB")}</dd></div>}
            {o.deliveries.some((d) => d.deliveredAt) && <div><dt>Delivered</dt><dd>{new Date(o.deliveries.find((d) => d.deliveredAt).deliveredAt).toLocaleString("en-GB")}</dd></div>}
          </dl>}
          {role === "admin" && o.link && <div className="dlv-otp"><Link className="outline-btn" to={o.link}>Inspect history{o.attention ? " and intervene" : ""}</Link></div>}

          {role === "vendor" && o.riderCarries && o.link && !o.closed && !o.done && <div className="dlv-otp">
            <Link className="outline-btn" to={o.link}>Open order: delivery person and pickup code</Link>
          </div>}

          {o.next && <div className="dlv-otp">
            {o.next && <button type="button" className="outline-btn" disabled={busy} onClick={() => advance(o, o.next[0])}>{busy ? "Saving…" : o.next[1]}</button>}
          </div>}

          {o.canConfirm && <div className="dlv-otp">
            <input inputMode="numeric" maxLength={6} value={codes[o.id] || ""} aria-label={`Delivery code for ${o.number}`}
              onChange={(e) => setCodes((s) => ({ ...s, [o.id]: e.target.value.replace(/\D/g, "").slice(0, 6) }))} placeholder="••••••" />
            <button type="button" className="gradient-btn" disabled={(codes[o.id] || "").length !== 6 || busy} onClick={() => confirm(o)}>
              <Icon name="check" size={16} />{busy ? "Verifying…" : o.pickup ? "Confirm pickup" : "Confirm delivery"}
            </button>
            <small className="tiny">{isCod(o.raw) ? "Collect the cash, then enter the code shown on the buyer's order page." : "Enter the code shown on the buyer's order page. It releases the held payment."}</small>
          </div>}

          {o.handedOver && !o.done && <p className="tiny success-text">Your items are delivered and your payment is released. Waiting for the other sellers in this order.</p>}

          {o.canShip && <div className="dlv-otp">
            <button type="button" className="gradient-btn" disabled={busy} onClick={() => ship(o)}>
              <Icon name="box" size={16} />{busy ? "Saving…" : "Mark as shipped"}
            </button>
            <small className="tiny">The vendor's payment is already secured in escrow.</small>
          </div>}

          {note?.text && <small className={note.ok ? "success-text" : "form-alert error"} role="status">{note.text}</small>}
        </div>;
      })}

      {filtered.length > perPage && <Pagination page={safePage} setPage={setPage} total={filtered.length} perPage={perPage} />}
    </div>
  </>;
}
