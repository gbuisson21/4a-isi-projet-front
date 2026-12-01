/* Commandes (réservations) : /api/user/orders (client) et /api/admin/orders (admin).
 * Simulation dans js/mock.js ; USE_MOCK.orders choisit. */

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
 * Le back renvoie pickup_date en datetime UTC : un retrait le 2 décembre arrive sous la forme
 * "2026-12-01T23:00:00Z" (minuit à Paris). Tout le front compare des jours "YYYY-MM-DD" :
 * on convertit donc en jour LOCAL (couper la chaîne donnerait la veille). */
function toLocalDay(value) {
  return value.includes("T") ? toIsoDate(new Date(value)) : value;
}

/** Commande du back -> même forme que partout dans le front (pickup_date en "YYYY-MM-DD"). */
function normalizeOrder(order) {
  return { ...order, pickup_date: toLocalDay(order.pickup_date) };
}

const ORDER_PAGE_SIZE = 1000; // le back pagine (100 par défaut) : on demande tout

/* ---------- Vraie API ---------- */
const realOrderApi = {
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

/* ---------- Commandes pas encore branchées ----------
 * Avec auth: false, la simulation ne reconnaît pas les vrais jetons et répondrait 401,
 * ce qui déconnecterait l'utilisateur (handleAuthError) dès qu'une page charge des commandes
 * (Mon compte, Admin > Comptes…). On renvoie donc une erreur 501 qui s'affiche sans déconnecter. */
const unavailableOrderApi = Object.fromEntries(
  Object.keys(realOrderApi).map((name) => [name, () => Promise.reject(
    new ApiError(501, "Les réservations ne sont pas encore disponibles (routes en cours de développement côté back)."),
  )]),
);

const OrderApi = !USE_MOCK.orders ? realOrderApi : USE_MOCK.auth ? mockOrderApi : unavailableOrderApi;
