/* Commandes (réservations) : /api/user/orders (client) et /api/admin/orders (admin). */

/* ---------- Statuts d'une commande (partagés par toutes les pages) ---------- */
const ORDER_STATUS = {
  pending: { label: "À retirer", badge: "badge--pending" },
  completed: { label: "Retirée", badge: "badge--done" },
  // Client absent (POST /admin/orders/{id}/no-show) ou refusée au comptoir.
  // La base n'accepte pas de statut « no_show » : c'est « cancelled » qui veut dire « non retirée ».
  cancelled: { label: "Non retirée", badge: "badge--out" },
};

function orderStatusBadge(status) {
  const s = ORDER_STATUS[status] ?? { label: status, badge: "" };
  return `<span class="badge ${s.badge}">${s.label}</span>`;
}

/* ---------- Dates ----------
 * Le back renvoie pickup_date en datetime UTC : un retrait le 2 décembre à 12h30 arrive sous
 * la forme "2026-12-02T11:30:00Z" (ou "2026-12-01T23:00:00Z" pour minuit à Paris).
 * Tout le front compare des jours "YYYY-MM-DD" : on extrait donc le jour LOCAL dans
 * `pickup_date` et l'heure LOCALE ("HH:MM") dans `pickup_time`. */
function splitPickupDateTime(value) {
  if (!value || !value.includes("T")) return { pickup_date: value, pickup_time: "" };
  const dt = new Date(value);
  const time = toIsoTime(dt);
  return {
    pickup_date: toIsoDate(dt),
    // Les commandes enregistrées sans heure arrivaient à minuit local ("00:00")
    pickup_time: time === "00:00" ? "" : time,
  };
}

/** Commande du back -> même forme que partout dans le front (pickup_date en "YYYY-MM-DD", pickup_time en "HH:MM"). */
function normalizeOrder(order) {
  return { ...order, ...splitPickupDateTime(order.pickup_date) };
}

const ORDER_PAGE_SIZE = 1000; // le back pagine (100 par défaut) : on demande tout

/* ---------- API ---------- */
const OrderApi = {
  /** POST /api/user/orders — body { pickup_date, products, menus } -> Order */
  create: async (body) => normalizeOrder(await api("/user/orders", {
    method: "POST",
    body: { products: [], menus: [], ...body }, // le back exige les deux listes
  })),

  /** GET /api/user/orders?status= -> Order[] (les plus récentes d'abord) */
  list: async (status) => (await api("/user/orders", { params: { status } })).map(normalizeOrder),

  /** DELETE /api/user/orders/{id} -> 204 */
  cancel: (id) => api(`/user/orders/${id}`, { method: "DELETE" }),

  /** GET /api/user/orders/{id}/token -> jeton signé à mettre dans le QR code */
  token: async (id) => (await api(`/user/orders/${id}/token`)).token,

  /** GET /api/admin/orders — filtres optionnels { pickup_date (jour de Paris), status, user_id } */
  adminList: async (params = {}) =>
    (await api("/admin/orders", { params: { ...params, size: ORDER_PAGE_SIZE } })).map(normalizeOrder),

  /** POST /api/admin/orders/check — body { status: "completed" | "cancelled", order: { token } }
   *  (400 si le QR code est invalide ou expiré : il vaut jusqu'à la fin du jour de retrait) */
  check: async (token, status) =>
    normalizeOrder(await api("/admin/orders/check", { method: "POST", body: { status, order: { token } } })),

  /** POST /api/admin/orders/{id}/no-show — client absent : la commande passe en « cancelled » */
  noShow: async (id) => normalizeOrder(await api(`/admin/orders/${id}/no-show`, { method: "POST" })),

  /** DELETE /api/admin/orders/{id} -> 204 */
  adminRemove: (id) => api(`/admin/orders/${id}`, { method: "DELETE" }),
};
