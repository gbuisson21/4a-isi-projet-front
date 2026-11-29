/* Réservations : /api/user/reservations (client) et /api/admin/reservations (admin).
 * Simulation dans js/mock.js ; USE_MOCK.orders choisit. */

/* ---------- Statuts d'une commande (partagés par toutes les pages) ---------- */
const ORDER_STATUS = {
  pending: { label: "À retirer", badge: "badge--pending" },
  completed: { label: "Retirée", badge: "badge--done" },
  no_show: { label: "Non retirée", badge: "badge--out" },
};

function orderStatusBadge(status) {
  const s = ORDER_STATUS[status] ?? { label: status, badge: "" };
  return `<span class="badge ${s.badge}">${s.label}</span>`;
}

/* ---------- Vraie API ---------- */
const realOrderApi = {
  /** POST /api/user/reservations — body { pickup_date, products?, menus? } -> Reservation */
  create: (body) => api("/user/reservations", { method: "POST", body }),
  /** GET /api/user/reservations?status= -> Reservation[] (plus récentes d'abord) */
  list: (status) => api("/user/reservations", { params: { status } }),
  /** DELETE /api/user/reservations/{id} -> 204 */
  cancel: (id) => api(`/user/reservations/${id}`, { method: "DELETE" }),

  /** GET /api/admin/reservations — filtres optionnels { pickup_date, status, user_id } */
  adminList: (params = {}) => api("/admin/reservations", { params }),
  /** POST /api/admin/reservations/{id}/check — status "completed" (récupérée) ou "no_show" */
  check: (id, status) => api(`/admin/reservations/${id}/check`, { method: "POST", body: { status } }),
  /** DELETE /api/admin/reservations/{id} -> 204 */
  adminRemove: (id) => api(`/admin/reservations/${id}`, { method: "DELETE" }),
};

/* ---------- Réservations pas encore branchées ----------
 * Avec auth: false, la simulation ne reconnaît pas les vrais jetons et répondrait 401,
 * ce qui déconnecterait l'utilisateur (handleAuthError) dès qu'une page charge des commandes
 * (Mon compte, Admin > Comptes…). On renvoie donc une erreur 501 qui s'affiche sans déconnecter. */
const unavailableOrderApi = Object.fromEntries(
  Object.keys(realOrderApi).map((name) => [name, () => Promise.reject(
    new ApiError(501, "Les réservations ne sont pas encore disponibles (routes en cours de développement côté back)."),
  )]),
);

const OrderApi = !USE_MOCK.orders ? realOrderApi : USE_MOCK.auth ? mockOrderApi : unavailableOrderApi;
