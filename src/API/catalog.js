import { client } from "./client";

// Dynamic categories, attributes, templates, category requests and seller
// collections (backend: routes/category.routes.js, routes/catalog.routes.js).
const data = (r) => r.data;

export const catalogApi = {
  // Categories
  tree: () => client.get("/categories", { params: { tree: "true" } }).then(data),
  search: (q) => client.get("/categories/search", { params: { q } }).then(data),
  filters: (idOrSlug) => client.get(`/categories/${idOrSlug}/filters`).then(data),
  template: (idOrSlug) => client.get(`/categories/${idOrSlug}/template`).then(data),
  adminTree: () => client.get("/categories/admin/tree").then(data),
  health: () => client.get("/categories/admin/health").then(data),
  revalidate: () => client.post("/categories/admin/revalidate").then(data),
  reorder: (items) => client.post("/categories/admin/reorder", { items }).then(data),
  createCategory: (body) => client.post("/categories", body).then(data),
  updateCategory: (id, body) => client.patch(`/categories/${id}`, body).then(data),
  removeCategory: (id) => client.delete(`/categories/${id}`).then(data),
  usage: (id) => client.get(`/categories/${id}/usage`).then(data),
  merge: (id, targetId) => client.post(`/categories/${id}/merge`, { targetId }).then(data),
  ownFields: (id) => client.get(`/categories/${id}/template/fields`).then(data),
  setTemplate: (id, fields, note) => client.put(`/categories/${id}/template`, { fields, note }).then(data),
  versions: (id) => client.get(`/categories/${id}/template/versions`).then(data),

  // Attributes
  attributes: (params) => client.get("/attributes", { params }).then(data),
  createAttribute: (body) => client.post("/attributes", body).then(data),
  updateAttribute: (id, body) => client.patch(`/attributes/${id}`, body).then(data),
  attributeUsage: (id) => client.get(`/attributes/${id}/usage`).then(data),
  removeAttribute: (id) => client.delete(`/attributes/${id}`).then(data),

  // Category requests
  requestCategory: (body) => client.post("/category-requests", body).then(data),
  myRequests: () => client.get("/category-requests/mine").then(data),
  requests: (params) => client.get("/category-requests", { params }).then(data),
  reviewRequest: (id, body) => client.post(`/category-requests/${id}/review`, body).then(data),

  // Seller collections
  myCollections: () => client.get("/collections/mine").then(data),
  createCollection: (body) => client.post("/collections", body).then(data),
  updateCollection: (id, body) => client.patch(`/collections/${id}`, body).then(data),
  removeCollection: (id) => client.delete(`/collections/${id}`).then(data),
  storeCollections: (vendorId) => client.get(`/collections/store/${vendorId}`).then(data),
};

/** Server field errors ([{ field, message }]) from a failed save, keyed by field. */
export const fieldErrors = (err) =>
  Object.fromEntries((err?.response?.data?.errors || []).filter((e) => e.field).map((e) => [e.field, e.message]));

/** Flattens a tree into [{ id, name, depth, path: [names], node }] in display order. */
export function flattenTree(tree, depth = 0, path = []) {
  const out = [];
  for (const node of tree || []) {
    const here = [...path, node.name];
    out.push({ id: String(node.id || node._id), name: node.name, depth, path: here, node });
    out.push(...flattenTree(node.children, depth + 1, here));
  }
  return out;
}
