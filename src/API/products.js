import { client } from "./client";

const toProductPayload = (payload) => {
  const {
    categoryId,
    mainImage,
    gallery,
    color,
    size,
    material,
    weight,
    capacity,
    model,
    ...rest
  } = payload;
  const media = { ...(payload.media || {}) };
  if (mainImage !== undefined) media.mainImage = mainImage;
  if (gallery !== undefined) media.gallery = gallery;
  const attributes = { ...(payload.attributes || {}) };
  for (const [key, value] of Object.entries({ color, size, material, weight, capacity, model })) {
    if (value !== undefined) attributes[key] = value;
  }
  const editableFields = [
    "name", "sku", "slug", "brand", "shortDescription", "description", "price",
    "discountPrice", "discountType", "discountValue", "discount", "costPrice", "stockQuantity",
    "lowStockThreshold", "status", "storeId",
    // Flash deal (dealPrice null ends it).
    "dealPrice", "dealStartsAt", "dealEndsAt", "dealQuantity",
    // Specifications from the category's template ({ attributeSlug: value }).
    "specs",
  ];
  const result = Object.fromEntries(editableFields
    .filter((key) => rest[key] !== undefined)
    .map((key) => [key, rest[key]]));
  if (categoryId !== undefined) result.category = categoryId;
  if (Object.keys(media).length) result.media = media;
  if (Object.keys(attributes).length) result.attributes = attributes;
  return result;
};

export const productsApi = {
  // Server-side shop: { products, total, page, pages, limit, priceRange, category }.
  browse: (params) => client.get("/products/browse", { params }).then((r) => r.data),
  // 2–4 ids: { fields: [{ slug, name }], products: [{ ...product, compare: { slug: text } }] }.
  compare: (ids) => client.get("/products/compare", { params: { ids: ids.join(",") } }).then((r) => r.data),
  getAll: (params) =>
    client.get("/products", { params }).then((r) => r.data),
  getById: (id) => {
    if (!id || id === "undefined") return Promise.reject(new Error("Product ID is missing."));
    return client.get(`/products/${id}`).then((r) => r.data.product);
  },
  getBySlug: (slug) =>
    client.get(`/products/slug/${slug}`).then((r) => r.data.product),
  getVendorProducts: () =>
    client.get("/products/vendor/me").then((r) => ({
      ...r.data,
      // Vendor CRUD responses expose Mongo's `_id`; the dashboard uses `id`.
      products: (r.data.products || []).map((product) => ({
        ...product,
        id: product.id || product._id,
      })),
    })),
  getRecommendations: (limit) =>
    client.get("/products/recommendations", { params: { limit } }).then((r) => r.data),
  // Bulk upload: up to 200 product rows (Premium tool when plans are on).
  bulkCreate: (products) =>
    client.post("/products/bulk", { products }).then((r) => r.data),
  create: (payload) =>
    client.post("/products", toProductPayload(payload)).then((r) => r.data),
  update: (id, payload) => {
    if (!id || id === "undefined") return Promise.reject(new Error("Product ID is missing."));
    return client.put(`/products/${id}`, toProductPayload(payload)).then((r) => r.data);
  },
  delete: (id) => {
    const productId = id || "";
    if (!productId) return Promise.reject(new Error("Product ID is missing."));
    return client.delete(`/products/${productId}`).then((r) => r.data);
  },
  // Inventory operations
  adjustStock: (id, payload) =>
    client.patch(`/products/${id}/stock`, payload).then((r) => r.data),
  moveToStore: (productIds, storeId, note) =>
    client.post("/products/vendor/move-store", { productIds, storeId, note }).then((r) => r.data),
  getStockMovements: (params) =>
    client.get("/products/vendor/stock-movements", { params }).then((r) => r.data),
  // Sizes/colours: replaces the product's list. [{ id?, options: { Size, Color }, price?, stockQuantity, sku? }]
  setVariants: (id, variants) =>
    client.put(`/products/${id}/variants`, { variants }).then((r) => r.data),
  // Flash deals on now and starting within a day: { live, upcoming, serverTime }
  deals: () => client.get("/products/deals").then((r) => r.data),
  // Back-in-stock and price-drop alerts.
  alertsOn: (id) => client.get(`/products/${id}/alerts`).then((r) => r.data),
  watch: (id, kind) => client.post(`/products/${id}/alerts`, { kind }).then((r) => r.data),
  unwatch: (id, kind) => client.delete(`/products/${id}/alerts/${kind}`).then((r) => r.data),
  myAlerts: () => client.get("/products/alerts/mine").then((r) => r.data.alerts || []),
};
