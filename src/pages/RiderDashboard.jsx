import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import DashboardLayout from "../components/DashboardLayout";
import { riderApi } from "../API/rider";
import { extractErrorMessage } from "../API/client";
import { PageHead, Metric, Loading, EmptyState, StatusPill, money, dateDMY } from "./seller/shared";
import LiveMap from "../components/LiveMap";
import { parcelPoints, minutesLeft, kmLeft } from "../utils/liveTracking";
import AutoPayoutCard from "../components/AutoPayoutCard";
import DistrictsPicker from "../components/DistrictsPicker";
import StageTimeline from "../components/StageTimeline";
import { getSocket } from "../services/socket";

const BOARD = ["rider", "board"];
// Collecting is confirmed by the seller entering your pickup code, so the only step you take is setting off.
const STEP_LABEL = { OUT_FOR_DELIVERY: "I'm on my way to the buyer" };
// The five states a parcel is told apart by, in the words delivery people see.
const STAGE_TEXT = {
  AVAILABLE: ["Available for delivery", "available"],
  CLAIMED: ["Claimed · being prepared", "claimed"],
  READY_FOR_PICKUP: ["Ready for pickup", "ready"],
  COLLECTED: ["Collected", "collected"],
  ON_THE_WAY: ["On the way", "collected"],
  DELIVERED: ["Delivered", "collected"],
};
const VEHICLE_LABEL = { BICYCLE: "Bicycle", MOTORCYCLE: "Motorcycle", CAR: "Car" };

// Everything on the rider's home, refreshed every 10 seconds (KitchenLink's rhythm).
async function loadBoard() {
  const { rider } = await riderApi.me();
  if (rider.status !== "APPROVED") return { rider, stats: null, active: null, offers: [] };
  const [stats, { delivery }] = await Promise.all([riderApi.stats(), riderApi.active()]);
  // Every approved delivery person sees the open orders their vehicle can carry, online or not.
  const offers = !delivery ? (await riderApi.available()).deliveries : [];
  return { rider, stats, active: delivery, offers };
}

/**
 * While online, the browser's position: at most every 4 s when moved 8 m or
 * more, and at least every 15 s (same rules as the app).
 */
function useSharedLocation(online) {
  const last = useRef(null);
  useEffect(() => {
    if (!online || !navigator.geolocation) return undefined;
    const watch = navigator.geolocation.watchPosition((p) => {
      const now = Date.now();
      const fix = { lat: p.coords.latitude, lng: p.coords.longitude, at: now };
      const { heading, speed, accuracy } = p.coords;
      const prev = last.current;
      const moved = prev ? Math.hypot((fix.lat - prev.lat) * 111320, (fix.lng - prev.lng) * 111320 * Math.cos((fix.lat * Math.PI) / 180)) : Infinity;
      if (prev && (now - prev.at < 4000 || (moved < 8 && now - prev.at < 15000))) return;
      last.current = fix;
      riderApi.sendLocation({
        lat: fix.lat, lng: fix.lng,
        // Heading is only meaningful while moving.
        heading: Number.isFinite(heading) && speed > 0.5 ? heading : null,
        speedMps: Number.isFinite(speed) ? speed : null,
        accuracyM: Number.isFinite(accuracy) ? accuracy : null,
      }).catch(() => {});
    }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
    return () => navigator.geolocation.clearWatch(watch);
  }, [online]);
}

function Approval({ rider }) {
  const text = {
    REJECTED: rider.reviewNote || "Contact Ikiguzi support to find out more.",
    SUSPENDED: rider.reviewNote || "Contact Ikiguzi support.",
  }[rider.status] || "Ikiguzi is checking your details. You'll get a text message once you can start delivering.";
  return <div className="verified-box"><b>{rider.status === "PENDING" ? "Waiting for approval" : "Your rider account"}</b> <StatusPill value={rider.status} /><p>{text}</p></div>;
}

/** The district the rider works in (Rwanda's 30). */
function DistrictCard({ rider, refresh }) {
  const saved = rider.districts?.length ? rider.districts : rider.district ? [rider.district] : [];
  const [districts, setDistricts] = useState(saved);
  const [note, setNote] = useState(null);
  const changed = districts.join("|") !== saved.join("|");
  const save = async () => {
    setNote(null);
    try { const r = await riderApi.setArea(districts); setNote({ ok: true, text: r.message }); await refresh(); }
    catch (err) { setNote({ ok: false, text: extractErrorMessage(err) }); }
  };
  return (
    <div className="data-card">
      <div className="data-card-head"><div><h3>Where you deliver</h3><span>{saved.length ? `${saved.join(", ")}.` : "Choose the districts you work in."} You're told about parcels waiting there, and offers also come by your live location.</span></div></div>
      {note && <div className={note.ok ? "form-alert success" : "form-error"}>{note.text}</div>}
      <DistrictsPicker value={districts} onChange={setDistricts} />
      <div className="row-actions">
        <button type="button" className="gradient-btn" disabled={!districts.length || !changed} onClick={save}>Save districts</button>
      </div>
    </div>
  );
}

function Home({ board, refresh }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = async (key, fn) => {
    setBusy(key); setError("");
    try { await fn(); await refresh(); } catch (err) { setError(extractErrorMessage(err)); } finally { setBusy(""); }
  };
  const { rider, stats, active, offers } = board;
  return (
    <>
      <PageHead eyebrow="DELIVERY" title={`Hello, ${(rider.name || "rider").split(" ")[0]}`} desc="Claim an order your vehicle can carry. You keep the whole delivery fee." />
      {error && <div className="form-error">{error}</div>}
      {rider.status !== "APPROVED" ? <Approval rider={rider} /> : <>
        <div className="data-card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div><b>{rider.isOnline ? "You're online" : "You're offline"}</b><p className="tiny">{rider.isOnline ? "Your location is shared while you are online." : "Go online to share your location so sellers can see you arriving."}</p></div>
          <button type="button" className={rider.isOnline ? "outline-btn" : "gradient-btn"} disabled={!!busy} onClick={() => run("online", () => riderApi.setOnline(!rider.isOnline))}>
            {busy === "online" ? "…" : rider.isOnline ? "Go offline" : "Go online"}
          </button>
        </div>
        <div className="metric-grid">
          <Metric icon="wallet" label="Today" value={money(stats.todayEarnings)} sub={`${stats.todayDeliveries} delivered`} />
          <Metric icon="chart" label="All time" value={money(stats.totalEarnings)} sub={`${stats.totalDeliveries} delivered`} />
        </div>
        {active
          ? <div className="data-card"><div className="data-card-head"><div><h3>Current delivery · {active.orderNumber}</h3><span>{active.statusLabel}</span></div><button type="button" className="gradient-btn" onClick={() => navigate("/delivery/trip")}>Open</button></div></div>
          : <div className="data-card">
            <div className="data-card-head"><div><h3>Available deliveries</h3><span>Orders your {VEHICLE_LABEL[rider.vehicleType]?.toLowerCase() || "vehicle"} can carry. The first delivery person to claim one gets it, so you can head to the seller while they prepare it.</span></div></div>
            {!offers.length && <EmptyState title="No deliveries right now" text="An order appears here the moment its seller accepts it, if your vehicle can carry it. Only stores that have a pickup pin and Ikiguzi delivery switched on send orders to delivery people; other sellers deliver their own." />}
            {offers.map((o) => (
              <div key={o.id} className="list-row rider-offer-row rider-job available">
                <div>
                  <b><a href={`/delivery/offers/${o.id}`} onClick={(e) => { e.preventDefault(); navigate(`/delivery/offers/${o.id}`); }}>Order {o.orderNumber}</a></b> · <b>{money(o.fee)}</b>
                  <span className="rider-tag">{o.waitingForSeller ? "Seller preparing it" : "Ready for pickup"}</span>
                  <p className="tiny">Pick up at <b>{o.pickup.name}</b>{o.pickup.address ? `, ${o.pickup.address}` : ""}</p>
                  <p className="tiny">{[o.distanceToPickupKm != null && `${o.distanceToPickupKm} km from you`, `${o.distanceKm} km trip`, o.dropoff.address && `to ${o.dropoff.address}`, `needs at least a ${(o.minVehicleLabel || "bicycle").toLowerCase()}`].filter(Boolean).join(" · ")}</p>
                </div>
                <div>
                  <button type="button" className="outline-btn" disabled={!!busy} onClick={() => run(`no-${o.id}`, () => riderApi.decline(o.id))}>Decline</button>
                  <button type="button" className="gradient-btn" disabled={!!busy} onClick={() => run(`yes-${o.id}`, async () => { await riderApi.accept(o.id); navigate("/delivery/trip"); })}>Claim</button>
                </div>
              </div>
            ))}
          </div>}
      </>}
      <DistrictCard rider={rider} refresh={refresh} />
    </>
  );
}

/** One parcel, opened from its notification: details, then accept or decline. */
function Offer({ id, board, refresh }) {
  const navigate = useNavigate();
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["rider", "offer", id], queryFn: () => riderApi.offer(id), refetchInterval: 10_000, retry: false });
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState("");
  const run = async (key, fn) => {
    setBusy(key); setFailed("");
    try { await fn(); await refresh(); await refetch(); } catch (err) { setFailed(extractErrorMessage(err)); } finally { setBusy(""); }
  };
  if (isPending) return <Loading />;
  if (error) {
    return (
      <>
        <PageHead eyebrow="DELIVERY" title="This parcel isn't available" />
        <div className="data-card">
          <p>{extractErrorMessage(error)}</p>
          <button type="button" className="gradient-btn" onClick={() => navigate("/delivery")}>See parcels near you</button>
        </div>
      </>
    );
  }
  const { delivery: o, mine, canTake } = data;
  if (mine) {
    return (
      <>
        <PageHead eyebrow="DELIVERY" title={`Your delivery · ${o.orderNumber}`} desc={o.statusLabel} />
        <div className="data-card"><button type="button" className="gradient-btn" onClick={() => navigate("/delivery/trip")}>Open the trip</button></div>
      </>
    );
  }
  const busyElsewhere = Boolean(board?.active);
  const maps = `https://www.google.com/maps/search/?api=1&query=${o.pickup.lat},${o.pickup.lng}`;
  return (
    <>
      <PageHead eyebrow="NEW DELIVERY" title={`${o.pickup.name} · ${money(o.fee)}`} desc="The first rider to accept gets the parcel." />
      {failed && <div className="form-error">{failed}</div>}
      <div className="data-card offer-card">
        <dl className="offer-facts">
          <div><dt>Order</dt><dd>{o.orderNumber}</dd></div>
          <div><dt>Pick up at</dt><dd>{o.pickup.name}{o.pickup.address && <small>{o.pickup.address}</small>}</dd></div>
          <div><dt>Deliver to</dt><dd>{o.dropoff.address || "Shown once you accept"}</dd></div>
          <div><dt>Distance</dt><dd>{[o.distanceToPickupKm != null && `${o.distanceToPickupKm} km to the store`, `${o.distanceKm} km trip`].filter(Boolean).join(" · ")}</dd></div>
          <div><dt>You earn</dt><dd><b>{money(o.fee)}</b></dd></div>
          <div><dt>Vehicle needed</dt><dd>At least a {(o.minVehicleLabel || "bicycle").toLowerCase()}</dd></div>
          <div><dt>Status</dt><dd>{o.waitingForSeller ? "The seller is still preparing it" : "Ready for pickup"}</dd></div>
        </dl>
        {o.waitingForSeller && <p className="tiny"><span className="rider-tag">Seller still preparing it</span> You can head over now. The card turns green and you get your pickup code when it's ready.</p>}
        <a className="text-btn" href={maps} target="_blank" rel="noreferrer">Open the store in maps</a>
        <div className="offer-actions">
          {busyElsewhere
            ? <p className="tiny">Finish your current delivery before taking another.</p>
            : <>
              <button type="button" className="outline-btn" disabled={!!busy} onClick={() => run("no", async () => { await riderApi.decline(o.id); navigate("/delivery"); })}>Decline</button>
              <button type="button" className="gradient-btn" disabled={!!busy || !canTake} onClick={() => run("yes", async () => { await riderApi.accept(o.id); navigate("/delivery/trip"); })}>{busy === "yes" ? "Claiming…" : "Claim this delivery"}</button>
            </>}
        </div>
        {!canTake && !busyElsewhere && <p className="tiny">{data.tooSmall ? `This order needs at least a ${(o.minVehicleLabel || "bicycle").toLowerCase()}, and your registered vehicle can't carry it.` : "You can't claim this one right now."}</p>}
      </div>
      <Progress job={o} />
    </>
  );
}

/** The same eight stages every screen shows; the server says which are done. */
function Progress({ job }) {
  if (!job.progress?.length) return null;
  return (
    <div className="data-card">
      <h3>Order progress</h3>
      <StageTimeline timeline={job.progress} />
    </div>
  );
}

/** The trip's map: where the rider is, the road to go, the next turn and time left. */
function Navigation({ job }) {
  const { data: nav } = useQuery({
    queryKey: ["rider", "navigation", job.id, job.status],
    queryFn: () => riderApi.navigation(job.id),
    refetchInterval: (q) => (q.state.data?.refreshAfterS || 4) * 1000,
  });
  if (!nav?.active) return null;
  const next = nav.route?.steps?.find((s) => s.distanceM > 0) || nav.route?.steps?.[0];
  return (
    <div className="data-card live-track">
      <div className="live-track-head">
        <h3>{nav.target === "store" ? `To ${nav.store.name}` : "To the buyer"}</h3>
        {nav.route && <div className="live-track-eta"><b>{minutesLeft(nav.route.durationS)} min</b><small className="tiny">{kmLeft(nav.route.distanceM)}</small></div>}
      </div>
      {next && nav.route.source !== "straight" && <div className="live-track-turn">{next.instruction}{next.distanceM > 0 ? ` in ${kmLeft(next.distanceM)}` : ""}</div>}
      {!nav.rider.location && <p className="tiny">Allow location in your browser so the map can follow you.</p>}
      <LiveMap points={parcelPoints(nav)} route={nav.route?.geometry} height={320} />
    </div>
  );
}

/** Blue while the seller is still preparing it, green and gently pulsing once it is ready to collect. */
function StatusCard({ job }) {
  const [label, tone] = STAGE_TEXT[job.stage] || [job.statusLabel, "claimed"];
  const text = {
    claimed: "Head to the seller now. This card turns green, and you get your pickup code, the moment the package is ready.",
    ready: "The package is ready. Show the seller the code below. When they enter it, the package counts as collected.",
    collected: job.stage === "COLLECTED" ? "You have the package. Head to the buyer and tap the button below when you set off." : "Give the buyer's code to confirm the delivery.",
  }[tone];
  return (
    <div className={`trip-status ${tone}`} role="status" aria-live="polite">
      <b>{label}</b>
      <span>{text}</span>
    </div>
  );
}

/** The pickup code to show the seller: only the delivery person who claimed the order ever sees it. */
function PickupCode({ job }) {
  if (job.status !== "ASSIGNED" || !job.ready) return null;
  if (job.pickupCodeLocked) return <div className="form-error">Too many wrong pickup codes. Contact Ikiguzi support to confirm this collection.</div>;
  if (!job.pickupCode) return <div className="data-card"><p className="tiny">Getting your pickup code…</p></div>;
  return (
    <div className="data-card pickup-code-card">
      <h3>Your pickup code</h3>
      <p className="tiny">Show this to {job.pickup.name}. They type it into their app to hand you the package. Don't share it with anyone else.</p>
      <strong className="pickup-code" aria-label={`Pickup code ${job.pickupCode.split("").join(" ")}`}>{job.pickupCode}</strong>
      {job.pickupCodeExpiresAt && <p className="tiny">Valid until {new Date(job.pickupCodeExpiresAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. Reopen this page for a fresh one.</p>}
    </div>
  );
}

/** Giving a claimed order back needs a reason, so the seller and Ikiguzi know why. */
function ReleaseForm({ job, run, navigate }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) return <button type="button" className="outline-btn" onClick={() => setOpen(true)}>I can't do this delivery</button>;
  return (
    <form className="data-card" onSubmit={(e) => { e.preventDefault(); run(async () => { await riderApi.handBack(job.id, reason.trim()); navigate("/delivery"); }); }}>
      <h3>Give this delivery back</h3>
      <p className="tiny">Another delivery person who can carry it will be able to claim it, and it won't be offered to you again. The seller is told. You can only do this before you collect the package.</p>
      <label className="field"><span>Why can't you do it?</span>
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} maxLength={300} required placeholder="For example: my bike has a flat tyre" />
      </label>
      <div className="row-actions">
        <button type="button" className="outline-btn" onClick={() => setOpen(false)}>Keep it</button>
        <button type="submit" className="danger-btn" disabled={reason.trim().length < 5}>Give it back</button>
      </div>
    </form>
  );
}

function Trip({ board, refresh }) {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const job = board.active;
  if (!job) return <><PageHead eyebrow="DELIVERY" title="Current delivery" /><EmptyState title="No delivery in progress" text="Claim an order on your dashboard to start one." /></>;
  const run = async (fn) => {
    setBusy(true); setError("");
    try { await fn(); await refresh(); } catch (err) { setError(extractErrorMessage(err)); } finally { setBusy(false); }
  };
  const next = job.allowedNextStatuses[0];
  const directions = (p) => p.lat != null && <a className="outline-btn compact-btn" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}>Directions</a>;
  return (
    <>
      <PageHead eyebrow={`DELIVERY · ${job.orderNumber}`} title={job.statusLabel} desc={`You earn ${money(job.fee)} for this order (${job.distanceKm} km). Needs at least a ${(job.minVehicleLabel || "bicycle").toLowerCase()}.`} />
      {error && <div className="form-error">{error}</div>}
      <StatusCard job={job} />
      <PickupCode job={job} />
      <Navigation job={job} />
      <Progress job={job} />
      <div className="data-card"><h3>{job.status === "ASSIGNED" ? "Pick up here" : "Picked up from"}</h3><p><b>{job.pickup.name}</b> · {job.pickup.address}</p>{job.status === "ASSIGNED" && directions(job.pickup)}</div>
      <div className="data-card">
        <h3>Deliver to</h3>
        <p><b>{job.customer?.name}</b> · {job.dropoff.address}</p>
        {job.itemCount > 0 && <p className="tiny">{job.itemCount} item{job.itemCount === 1 ? "" : "s"}</p>}
        {job.customer?.phone && <a className="outline-btn compact-btn" href={`tel:${job.customer.phone}`}>Call the buyer</a>} {job.status !== "ASSIGNED" && directions(job.dropoff)}
      </div>
      {next && <button type="button" className="gradient-btn" disabled={busy} onClick={() => window.confirm(`${STEP_LABEL[next]}?`) && run(() => riderApi.step(job.id, next))}>{busy ? "…" : STEP_LABEL[next]}</button>}
      {job.status === "ASSIGNED" && <ReleaseForm job={job} run={run} navigate={navigate} />}
      {job.canConfirm && <form className="data-card" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await riderApi.confirm(job.id, code.trim()); window.alert(`Delivered. You earned ${money(r.earned)}.`); navigate("/delivery"); }); }}>
        <h3>The buyer's delivery code</h3>
        <p className="tiny">Ask for the 6-digit code on their order only when the package is in their hands. Five wrong codes lock the delivery for Ikiguzi support.</p>
        <input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••" aria-label="Delivery code" />
        <button type="submit" className="gradient-btn" disabled={busy || code.length !== 6}>Confirm delivery</button>
      </form>}
    </>
  );
}

function Earnings({ board }) {
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ["rider", "earnings"], queryFn: () => Promise.all([riderApi.wallet(), riderApi.withdrawals(), riderApi.history()]) });
  const [form, setForm] = useState({ amount: "", name: board.rider.name || "", number: board.rider.phone || "" });
  const [notice, setNotice] = useState(null);
  if (isPending) return <Loading />;
  const [{ wallet }, { payouts }, { deliveries }] = data;
  const submit = async (e) => {
    e.preventDefault(); setNotice(null);
    try {
      const r = await riderApi.withdraw(Number(form.amount), form.name.trim(), form.number.trim());
      setNotice({ ok: true, text: r.message }); setForm((f) => ({ ...f, amount: "" }));
      queryClient.invalidateQueries({ queryKey: ["rider", "earnings"] });
    } catch (err) { setNotice({ ok: false, text: extractErrorMessage(err) }); }
  };
  return (
    <>
      <PageHead eyebrow="DELIVERY" title="Earnings" desc="Each delivered parcel adds its whole delivery fee here." />
      <div className="metric-grid">
        <Metric icon="wallet" label="Available" value={money(wallet.available)} />
        <Metric icon="chart" label="Earned in total" value={money(wallet.totalEarned)} sub={`${money(wallet.totalWithdrawn)} withdrawn`} />
      </div>
      <AutoPayoutCard defaultName={board.rider.name || ""} defaultPhone={board.rider.phone || ""} onSaved={() => queryClient.invalidateQueries({ queryKey: ["rider", "earnings"] })} />
      <form className="data-card" onSubmit={submit}>
        <h3>Withdraw to mobile money</h3>
        {notice && <div className={notice.ok ? "form-alert success" : "form-error"}>{notice.text}</div>}
        <label className="field"><span>Amount (RWF)</span><input inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder={`At least ${money(wallet.minimumWithdrawal)}`} /></label>
        <label className="field"><span>Account holder name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="field"><span>Mobile money number</span><input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} /></label>
        <button type="submit" className="gradient-btn" disabled={wallet.available < wallet.minimumWithdrawal}>Withdraw</button>
      </form>
      <div className="data-card"><h3>Withdrawals</h3>{!payouts.length && <EmptyState title="No withdrawals yet" />}{payouts.map((p) => <p key={p._id || p.id}><b>{money(p.amount)}</b> · {p.payoutDetails?.accountNumber} · {dateDMY(p.createdAt)} <StatusPill value={p.status} /></p>)}</div>
      <div className="data-card"><h3>Delivered</h3>{!deliveries.length && <EmptyState title="No deliveries yet" />}{deliveries.map((d) => <p key={d.id}><b>{d.pickup.name}</b> → {d.customer?.name} · {d.orderNumber} · {dateDMY(d.deliveredAt)} · <b>{money(d.fee)}</b></p>)}</div>
    </>
  );
}

/** `/delivery/*`: the Ikiguzi rider's dashboard, trip and earnings. */
export default function RiderDashboard() {
  const path = useLocation().pathname;
  const queryClient = useQueryClient();
  const { data: board, error, isPending } = useQuery({ queryKey: BOARD, queryFn: loadBoard, refetchInterval: 10_000 });
  useSharedLocation(Boolean(board?.rider?.isOnline && board.rider.status === "APPROVED"));
  // A new order opening up, a package becoming ready: the board updates at once, with no manual refresh.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onNote = () => { queryClient.invalidateQueries({ queryKey: BOARD }); queryClient.invalidateQueries({ queryKey: ["rider", "offer"] }); };
    socket.on("notification", onNote);
    return () => socket.off("notification", onNote);
  }, [queryClient]);
  const refresh = () => queryClient.invalidateQueries({ queryKey: BOARD });
  const page = isPending ? <Loading />
    : error ? <div className="form-error">{extractErrorMessage(error)}</div>
    : path.startsWith("/delivery/offers/") ? <Offer id={path.split("/")[3]} board={board} refresh={refresh} />
    : path.startsWith("/delivery/trip") ? <Trip board={board} refresh={refresh} />
    : path.startsWith("/delivery/earnings") ? <Earnings board={board} />
    : <Home board={board} refresh={refresh} />;
  return <DashboardLayout>{page}</DashboardLayout>;
}
