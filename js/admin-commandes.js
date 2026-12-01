/* Page Admin > Commandes :
 *   GET    /api/admin/orders?pickup_date=…&user_id=…   liste filtrée
 *          (?user_id= dans l'URL de la page : commandes d'un client, depuis Admin > Comptes)
 *   POST   /api/admin/orders/check   { status: "completed", order: { token } }
 *          -> le back valide avec le jeton du QR code du client, pas avec le numéro :
 *             le retrait se valide donc par scan ou en collant le code, plus depuis la liste.
 *   POST   /api/admin/orders/{id}/no-show   client absent (bouton « Non venue ») -> « cancelled »
 *   DELETE /api/admin/orders/{id}
 */

if (requireRole("admin")) {
  const listEl = document.getElementById("orders");
  const statsEl = document.getElementById("stats");
  const dayLabelEl = document.getElementById("day-label");
  const searchEl = document.getElementById("search");
  const statusEl = document.getElementById("status");
  const quickForm = document.getElementById("quick-check");
  const quickInput = document.getElementById("quick-input");


  // ?user_id=… : commandes d'un seul client, toutes dates et tous statuts
  const userId = Number(new URLSearchParams(location.search).get("user_id")) || null;
  let day = userId ? null : toIsoDate(new Date()); // null = toutes les dates
  let orders = [];
  if (userId) statusEl.value = "";

  /* ---------- Affichage ---------- */

  function renderStats() {
    const count = (status) => orders.filter((o) => o.status === status).length;
    const sum = (status) => orders.filter((o) => o.status === status).reduce((s, o) => s + o.total_price, 0);
    const stat = (value, label) => `<div class="stats__item"><span class="stats__value">${value}</span><span class="stats__label">${label}</span></div>`;
    statsEl.innerHTML =
      stat(count("pending"), "À retirer") +
      stat(count("completed"), "Retirées") +
      stat(count("cancelled"), "Non retirées") +
      stat(formatPrice(sum("completed")), `Encaissé · ${formatPrice(sum("pending"))} attendus`);
  }

  function renderOrder(order) {
    const status = ORDER_STATUS[order.status] ?? { label: order.status, badge: "" };
    const lines = [...order.menus, ...order.products]
      .map((l) => `<li><strong>${l.quantity} ×</strong> ${escapeHtml(l.name)}</li>`)
      .join("");
    return `
      <article class="card admin-row order-row order-row--${order.status}" id="order-${order.id}">
        <div class="order-row__id">N°${order.id}</div>
        <div class="admin-row__main">
          <div class="admin-row__title">
            <a class="admin-row__name" href="admin-commandes.html?user_id=${order.user.id}" title="Toutes les commandes de ${escapeHtml(order.user.username)}">${escapeHtml(order.user.username)}</a>
            <span class="badge ${status.badge}">${status.label}</span>
          </div>
          <div class="admin-row__meta">Retrait ${formatPickup(order.pickup_date, order.pickup_time)}</div>
          <ul class="order-row__lines">${lines}</ul>
        </div>
        <span class="price admin-row__price">${formatPrice(order.total_price)}</span>
        <div class="admin-row__actions">
          ${order.status === "pending" ? `<button class="btn" type="button" data-no-show="${order.id}">Non venue</button>` : ""}
          <button class="btn btn--danger" type="button" data-delete="${order.id}" aria-label="Supprimer la commande n°${order.id}">Suppr.</button>
        </div>
      </article>`;
  }

  function renderList() {
    const query = searchEl.value.trim().toLowerCase().replace(/^n°\s*/, "");
    const status = statusEl.value;
    const filtered = orders
      .filter((o) => !status || o.status === status)
      .filter((o) => !query || o.user.username.toLowerCase().includes(query) || String(o.id) === query);
    if (day) {
      filtered.sort((a, b) => (a.pickup_time || "99:99").localeCompare(b.pickup_time || "99:99") || a.id - b.id);
    }

    let empty = "Aucune commande ne correspond.";
    if (!orders.length) empty = day ? "Aucune commande pour ce jour." : "Aucune commande.";
    else if (status === "pending" && !query && !filtered.length) empty = "Toutes les commandes de ce jour ont été traitées. 🎉";

    listEl.innerHTML = filtered.length ? filtered.map(renderOrder).join("") : `<p class="state">${empty}</p>`;
  }

  function renderDayLabel() {
    const isToday = day === toIsoDate(new Date());
    dayLabelEl.textContent = day
      ? `${isToday ? "Aujourd'hui, " : ""}${formatDate(parseDate(day))}`
      : "Toutes les dates";
    document.getElementById("today").classList.toggle("btn--primary", isToday);
    document.getElementById("all-days").classList.toggle("btn--primary", !day);
    document.getElementById("prev-day").disabled = !day;
    document.getElementById("next-day").disabled = !day;
  }

  async function loadOrders() {
    renderDayLabel();
    showLoading(listEl);
    try {
      const params = {};
      if (day) params.pickup_date = day;
      if (userId) params.user_id = userId;
      orders = await OrderApi.adminList(params);
      renderStats();
      renderList();
    } catch (error) {
      statsEl.innerHTML = "";
      showError(listEl, error);
    }
  }


  /** Bandeau « Commandes de X » quand la page est filtrée sur un client. */
  async function renderUserFilter() {
    const el = document.getElementById("user-filter");
    if (!userId) return;
    let name = `client n°${userId}`;
    try {
      name = (await AuthApi.listUsers()).find((u) => u.id === userId)?.username ?? name;
    } catch { /* on garde le numéro */ }
    el.innerHTML = `Commandes de <strong>${escapeHtml(name)}</strong>
      <a class="btn" href="admin-comptes.html">← Comptes</a>
      <a class="btn" href="admin-commandes.html">✕ Tous les clients</a>`;
    el.hidden = false;
  }

  /* ---------- Actions ---------- */

  /** Remplace une commande mise à jour par le back et rafraîchit l'affichage. */
  function replaceOrder(updated) {
    const index = orders.findIndex((o) => o.id === updated.id);
    if (index >= 0) orders[index] = updated;
    renderStats();
    renderList();
    return updated;
  }

  /** Valide une commande avec le code de son QR (jeton) et met la liste à jour. */
  async function checkOrder(code, status) {
    return replaceOrder(await OrderApi.check(code, status));
  }

  listEl.addEventListener("click", async (event) => {
    const noShowBtn = event.target.closest("[data-no-show]");
    if (noShowBtn) {
      const order = orders.find((o) => o.id === Number(noShowBtn.dataset.noShow));
      if (!confirm(`Marquer la commande n°${order.id} de ${order.user.username} comme non retirée ?`)) return;
      noShowBtn.disabled = true;
      try {
        replaceOrder(await OrderApi.noShow(order.id));
        flash(`Commande n°${order.id} marquée non retirée.`);
      } catch (error) {
        flash(error.message, true);
        noShowBtn.disabled = false;
      }
      return;
    }

    const deleteBtn = event.target.closest("[data-delete]");
    if (deleteBtn) {
      const order = orders.find((o) => o.id === Number(deleteBtn.dataset.delete));
      if (!confirm(`Supprimer définitivement la commande n°${order.id} de ${order.user.username} ?`)) return;
      deleteBtn.disabled = true;
      try {
        await OrderApi.adminRemove(order.id);
        orders = orders.filter((o) => o.id !== order.id);
        renderStats();
        renderList();
        flash(`Commande n°${order.id} supprimée.`);
      } catch (error) {
        flash(error.message, true);
        deleteBtn.disabled = false;
      }
    }
  });

  /** Valide le retrait d'une commande à partir du code de son QR (saisie ou scan). */
  async function validatePickup(code) {
    const order = await checkOrder(code, "completed");
    // Commande d'un autre jour que celui affiché : on recharge
    if (!orders.some((o) => o.id === order.id)) loadOrders();
    return order;
  }

  /* Validation rapide par saisie */
  quickForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = quickInput.value.trim();
    if (!orderIdFromCode(code)) {
      flash("Collez le code de retrait du client (affiché sous son QR code).", true);
      return;
    }
    const submit = quickForm.querySelector("[type=submit]");
    submit.disabled = true;
    try {
      const order = await validatePickup(code);
      flash(`Commande n°${order.id} validée : ${formatPrice(order.total_price)} à encaisser auprès de ${order.user.username}.`);
      quickInput.value = "";
    } catch (error) {
      flash(error.message, true);
    } finally {
      submit.disabled = false;
      quickInput.focus();
    }
  });

  /* Scanner de QR code : js/admin-scanner.js */
  initScanner({ onValidate: validatePickup });

  /* ---------- Navigation entre les jours ---------- */

  const moveDay = (offset) => {
    day = toIsoDate(addDays(parseDate(day), offset));
    loadOrders();
  };
  document.getElementById("prev-day").addEventListener("click", () => moveDay(-1));
  document.getElementById("next-day").addEventListener("click", () => moveDay(1));
  document.getElementById("today").addEventListener("click", () => { day = toIsoDate(new Date()); loadOrders(); });
  document.getElementById("all-days").addEventListener("click", () => { day = null; loadOrders(); });
  searchEl.addEventListener("input", renderList);
  statusEl.addEventListener("change", renderList);

  renderUserFilter();
  loadOrders();
}
