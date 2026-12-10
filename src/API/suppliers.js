import { client } from "./client";

export const suppliersApi = {
  getAll: (params) =>
    client.get("/suppliers", { params }).then((r) => r.data),
  getByIdOrSlug: (idOrSlug) =>
    client.get(`/suppliers/${idOrSlug}`).then((r) => r.data),
  getProducts: (id) =>
    client.get(`/suppliers/${id}/products`).then((r) => r.data),
  onboard: (payload) =>
    client.post("/suppliers/onboard", payload).then((r) => r.data),
  getMyProfile: () =>
    client.get("/suppliers/me/profile").then((r) => r.data),
  updateMyProfile: (payload) =>
    client.patch("/suppliers/me/profile", payload).then((r) => r.data),
  getMyProducts: () =>
    client.get("/suppliers/me/products").then((r) => r.data),
  createProduct: (payload) =>
    client.post("/suppliers/me/products", payload).then((r) => r.data),
  updateProduct: (id, payload) =>
    client.put(`/suppliers/me/products/${id}`, payload).then((r) => r.data),
  deleteProduct: (id) =>
    client.delete(`/suppliers/me/products/${id}`).then((r) => r.data),
  // { mode: "add" | "remove" | "set", quantity, reason, note } -> { product, movement }
  adjustStock: (id, payload) =>
    client.patch(`/suppliers/me/products/${id}/stock`, payload).then((r) => r.data),
  getStockMovements: (params) =>
    client.get("/suppliers/me/stock-movements", { params }).then((r) => r.data),
  // Selling to buyers: publish { price, units } moves units from wholesale
  // stock onto a marketplace listing; listing-stock { mode: add|remove, units }.
  publish: (id, payload) =>
    client.post(`/suppliers/me/products/${id}/publish`, payload).then((r) => r.data),
  moveListingStock: (id, payload) =>
    client.post(`/suppliers/me/products/${id}/listing-stock`, payload).then((r) => r.data),
  unpublish: (id) =>
    client.post(`/suppliers/me/products/${id}/unpublish`).then((r) => r.data),
  moveToStore: (productIds, storeId, note) =>
    client.post("/suppliers/me/products/move-store", { productIds, storeId, note }).then((r) => r.data),
  // Supplier stores (warehouses, depots, branches). Same shapes as storesApi:
  // getMyStores -> { store: primary, stores: [...with productCount], maxStores }
  getMyStores: () =>
    client.get("/suppliers/me/stores").then((r) => r.data),
  createStore: (payload) =>
    client.post("/suppliers/me/stores", payload).then((r) => r.data),
  updateStore: (id, payload) =>
    client.put(`/suppliers/me/stores/${id}`, payload).then((r) => r.data),
  setPrimaryStore: (id) =>
    client.patch(`/suppliers/me/stores/${id}/primary`).then((r) => r.data),
  removeStore: (id) =>
    client.delete(`/suppliers/me/stores/${id}`).then((r) => r.data),
  getFinanceSummary: () =>
    client.get("/suppliers/me/finance/summary").then((r) => r.data),
  getFinanceLedger: (params) =>
    client.get("/suppliers/me/finance/ledger", { params }).then((r) => r.data),
  getPayouts: (params) =>
    client.get("/suppliers/me/finance/payouts", { params }).then((r) => r.data),
  // Plans (Free / Premium), shared with sellers.
  getSubscription: () =>
    client.get("/suppliers/me/subscription").then((r) => r.data),
  changeSubscription: (plan) =>
    client.post("/suppliers/me/subscription", { plan }).then((r) => r.data),
  getAnalytics: (params) =>
    client.get("/suppliers/me/finance/analytics", { params }).then((r) => r.data),
  getDeliverySummary: () =>
    client.get("/suppliers/me/delivery/summary").then((r) => r.data),
  // method: MTN_MOMO | AIRTEL_MONEY | BANK_TRANSFER; destination: phone or account.
  requestPayout: (payload) =>
    client.post("/suppliers/me/finance/payouts", payload).then((r) => r.data),
  getTeam: () =>
    client.get("/suppliers/me/team").then((r) => r.data),
  getTeamSummary: () =>
    client.get("/suppliers/me/team/summary").then((r) => r.data),
  getTeamActivity: (params = {}) =>
    client.get("/suppliers/me/team/activity", { params }).then((r) => r.data),
  addTeamMember: (payload) =>
    client.post("/suppliers/me/team", payload).then((r) => r.data),
  updateTeamMember: (id, payload) =>
    client.patch(`/suppliers/me/team/${id}`, payload).then((r) => r.data),
  removeTeamMember: (id) =>
    client.delete(`/suppliers/me/team/${id}`).then((r) => r.data),
  resetTeamPassword: (id, password) =>
    client.post(`/suppliers/me/team/${id}/password`, { password }).then((r) => r.data),
  getReviews: (params) =>
    client.get("/suppliers/me/reviews", { params }).then((r) => r.data),
};
