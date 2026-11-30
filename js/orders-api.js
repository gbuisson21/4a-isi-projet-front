/* Commandes (réservations) : /api/user/orders (client) et /api/admin/orders (admin).
 * Simulation dans js/mock.js ; USE_MOCK.orders choisit. */

/* ---------- Statuts d'une commande (partagés par toutes les pages) ---------- */
const ORDER_STATUS = {
  pending: { label: "À retirer", badge: "badge--pending" },
  completed: { label: "Retirée", badge: "badge--done" },
  cancelled: { label: "Annulée", badge: "badge--out" }, // refusée au comptoir (POST /admin/orders/check)
  no_show: { label: "Non retirée", badge: "badge--out" }, // pas encore de route côté back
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

  /** GET /api/user/orders -> Order[]. Le back ne filtre pas par statut : on le fait ici. */
  list: async (status) => {
    const orders = (await api("/user/orders")).map(normalizeOrder);
    return status ? orders.filter((o) => o.status === status) : orders;
  },

  /** DELETE /api/user/orders/{id} -> 204 */
  cancel: (id) => api(`/user/orders/${id}`, { method: "DELETE" }),

  /** GET /api/user/orders/{id}/token -> jeton signé à mettre dans le QR code */
  token: async (id) => (await api(`/user/orders/${id}/token`)).token,

  /** GET /api/admin/orders — filtres optionnels { pickup_date, status, user_id } */
  adminList: async ({ pickup_date, ...params } = {}) => {
    // ⚠️ Le back filtre pickup_date sur le jour UTC : les commandes d'un jour (stockées à 23h UTC
    // la veille) ne sortent pas. En attendant sa correction, on filtre le jour ici.
    const orders = (await api("/admin/orders", { params: { ...params, size: ORDER_PAGE_SIZE } })).map(normalizeOrder);
    return pickup_date ? orders.filter((o) => o.pickup_date === pickup_date) : orders;
  },

  /** POST /api/admin/orders/check — body { status: "completed" | "cancelled", order: { token } } */
  check: async (token, status) => {
    try {
      return normalizeOrder(await api("/admin/orders/check", { method: "POST", body: { status, order: { token } } }));
    } catch (error) {
      // Jeton illisible, falsifié ou expiré : le back répond 500 au lieu d'une erreur propre
      if (error.status === 500) throw new ApiError(400, "QR code invalide ou expiré.");
      throw error;
    }
  },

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
