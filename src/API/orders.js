import { client } from "./client";
import { getVisitorId } from "./affiliates";

// Every order handed to the UI has `id`, whatever the backend version sends.
const withOrderId = (order) => (order ? { ...order, id: order.id || order._id } : order);

// Checkout payload: the server prices everything; the client only says what,
// where and to whom. `recipient` is who receives the parcel. `visitorId` lets
// the server credit the affiliate whose link the buyer clicked (the server
// resolves the attribution itself; nothing affiliate-related is trusted here).
const checkoutBody = ({ shippingAddress = {}, recipient = {}, deliveryMethod = "standard", paymentMethod = "MOMO", couponCode }) => ({
  shippingAddress: {
    street: shippingAddress.street || "",
    district: shippingAddress.district || "",
    sector: shippingAddress.sector || "",
    province: shippingAddress.province || "",
    country: "Rwanda",
  },
  recipient: {
    name: recipient.name || "",
    phone: recipient.phone || "",
    email: recipient.email || "",
  },
  deliveryMethod,
  paymentMethod,
  visitorId: getVisitorId() || undefined,
  // Seller coupon; the server validates and prices it.
  couponCode: couponCode || undefined,
});


export const ordersApi = {
  checkout: (payload) =>
    client.post("/orders/checkout", checkoutBody(payload)).then((r) => ({ ...r.data, order: withOrderId(r.data.order) })),
  directCheckout: (payload) =>
    client
      .post("/orders/direct-checkout", { ...checkoutBody(payload), items: payload.items || [] })
      .then((r) => ({ ...r.data, order: withOrderId(r.data.order) })),
  getMyOrders: () =>
    client.get("/orders/my-orders").then((r) => ({ ...r.data, orders: (r.data.orders || []).map(withOrderId) })),
  getVendorOrders: () =>
    client.get("/orders/vendor/orders").then((r) => r.data),
  // All marketplace orders (super_admin only).
  getAll: () =>
    client.get("/orders").then((r) => ({ ...r.data, orders: (r.data.orders || []).map(withOrderId) })),
  getById: (id) => {
    if (!id || id === "undefined") return Promise.reject(new Error("A valid order ID is required."));
    return client.get(`/orders/${id}`).then((r) => ({ ...r.data, order: withOrderId(r.data.order) }));
  },
  updateStatus: (id, status) =>
    client.patch(`/orders/${id}/status`, { status }).then((r) => r.data),
  // Seller records an order taken in person / by phone.
  createManual: (payload) =>
    client.post("/orders/vendor/manual", payload).then((r) => r.data),
  // No Ikiguzi rider took the parcel: the seller delivers it (and keeps the fee).
  deliverMyself: (orderId) => client.post(`/orders/vendor/${orderId}/self-deliver`).then((r) => r.data),
  updateVendorOrderStatus: (payload) =>
    client.patch("/orders/vendor/status", payload).then((r) => r.data),
  // The seller types the pickup code the delivery person shows: that alone confirms collection.
  verifyPickup: (id, code) => client.post(`/orders/vendor/${id}/verify-pickup`, { code }).then((r) => r.data),
  // An order the seller was going to deliver: let Ikiguzi delivery workers deliver it instead (seller only).
  useIkiguziDelivery: (id) => client.post(`/orders/vendor/${id}/ikiguzi-delivery`).then((r) => r.data),
  // The smallest vehicle the order needs: BICYCLE | MOTORCYCLE | CAR.
  setVehicle: (id, vehicle) => client.patch(`/orders/vendor/${id}/vehicle`, { vehicle }).then((r) => r.data),
  confirmDelivery: (id, deliveryOtp) => {
    if (!id || id === "undefined") return Promise.reject(new Error("A valid order ID is required."));
    return client.patch(`/orders/${id}/deliver`, { deliveryOtp }).then((r) => r.data);
  },
  cancel: (id) => {
    if (!id || id === "undefined") return Promise.reject(new Error("A valid order ID is required."));
    return client.post(`/orders/${id}/cancel`).then((r) => ({ ...r.data, order: withOrderId(r.data.order) }));
  },
};
