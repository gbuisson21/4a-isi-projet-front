/* Catalogue : produits, menus et planning (pages publiques) et leur gestion (pages admin),
 * plus les jours de fermeture (Admin > Fermetures). */

const ProductsApi = {
  /** GET /api/products -> Product[] (le back pagine : on demande une grande page) */
  list: () => api("/products", { params: { page: 0, size: 100 } }),
  /** GET /api/products/{id} -> Product */
  get: (id) => api(`/products/${id}`),
  /** POST /api/admin/products — body { name, price, stock } -> Product */
  create: (body) => api("/admin/products", { method: "POST", body }),
  /** PUT /api/admin/products/{id} — body { name?, price? } -> Product */
  update: (id, body) => api(`/admin/products/${id}`, { method: "PUT", body }),
  /** PUT /api/admin/products/{id}/stock — body { stock } -> Product (0 = indisponible) */
  setStock: (id, stock) => api(`/admin/products/${id}/stock`, { method: "PUT", body: { stock } }),
  /** DELETE /api/admin/products/{id} (409 si le produit est dans un menu) */
  remove: (id) => api(`/admin/products/${id}`, { method: "DELETE" }),
};

const MenusApi = {
  /** GET /api/menus — `date` optionnelle ("YYYY-MM-DD") -> Menu[] */
  list: ({ date } = {}) => api("/menus", { params: { date } }),
  /** GET /api/menus/{id} -> Menu */
  get: (id) => api(`/menus/${id}`),
  /** POST /api/admin/menus — body { name, price, start_date, end_date, product_ids } -> Menu */
  create: (body) => api("/admin/menus", { method: "POST", body }),
  /** PUT /api/admin/menus/{id} — mêmes champs, tous optionnels -> Menu */
  update: (id, body) => api(`/admin/menus/${id}`, { method: "PUT", body }),
  /** DELETE /api/admin/menus/{id} -> 204 */
  remove: (id) => api(`/admin/menus/${id}`, { method: "DELETE" }),
};

const PlanningApi = {
  /** GET /api/planning?start_date=&end_date= -> PlanningDay[] */
  get: ({ start_date, end_date }) => api("/planning", { params: { start_date, end_date } }),
};

const ClosuresApi = {
  /** GET /api/admin/closures?from_date= -> Closure[] ({ id, date, reason }), triées par date */
  list: ({ from_date } = {}) => api("/admin/closures", { params: { from_date } }),
  /** POST /api/admin/closures — body { date, reason? } -> Closure (409 si le jour est déjà fermé) */
  create: (body) => api("/admin/closures", { method: "POST", body }),
  /** DELETE /api/admin/closures/{id} */
  remove: (id) => api(`/admin/closures/${id}`, { method: "DELETE" }),
};
