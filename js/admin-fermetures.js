/* Page Admin > Fermetures : liste (GET), ajout (POST) et suppression (DELETE)
 * sur /api/admin/closures. Les appels passent par AdminClosuresApi (js/catalog-api.js).
 * Le planning public (GET /api/planning) affiche ensuite ces jours comme fermés. */

const listEl = document.getElementById("closures");
const countEl = document.getElementById("count");
const showPastEl = document.getElementById("show-past");
const form = document.getElementById("closure-form");
const addBtn = document.getElementById("add-btn");

let closures = [];

const today = () => toIsoDate(new Date());
const DAY_MS = 24 * 60 * 60 * 1000;

/* ---------- Liste ---------- */

function closureStatus(closure) {
  const t = today();
  if (closure.date === t) return { key: "today", label: "Aujourd'hui" };
  if (closure.date > t) return { key: "upcoming", label: "À venir" };
  return { key: "past", label: "Passée" };
}

/** "dans 3 jours", "demain"… pour les fermetures à venir. */
function relativeDay(closure) {
  const days = Math.round((parseDate(closure.date) - parseDate(today())) / DAY_MS);
  if (days === 1) return "demain";
  if (days > 1) return `dans ${days} jours`;
  return "";
}

function renderRow(closure) {
  const status = closureStatus(closure);
  const when = relativeDay(closure);
  const reason = closure.reason ? escapeHtml(closure.reason) : "Sans motif";
  return `
    <article class="card admin-row closure-row${status.key === "past" ? " admin-row--past" : ""}">
      <div class="admin-row__main">
        <div class="admin-row__title">
          <span class="admin-row__name">${formatDate(parseDate(closure.date), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
          <span class="badge badge--${status.key}">${status.label}</span>
        </div>
        <div class="admin-row__meta">${reason}${when ? ` · ${when}` : ""}</div>
      </div>
      <div class="admin-row__actions">
        <button class="btn btn--danger" type="button" data-delete="${closure.id}">Supprimer</button>
      </div>
    </article>`;
}

function renderList() {
  const t = today();
  const upcoming = closures.filter((c) => c.date >= t);
  const visible = (showPastEl.checked ? closures : upcoming)
    .slice()
    .sort((a, b) => (showPastEl.checked ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));

  countEl.textContent = `${upcoming.length} fermeture${upcoming.length > 1 ? "s" : ""} à venir`;
  listEl.innerHTML = visible.length
    ? visible.map(renderRow).join("")
    : `<p class="state">${closures.length ? "Aucune fermeture à venir." : "Aucun jour de fermeture déclaré."}</p>`;
}

async function loadClosures() {
  showLoading(listEl);
  try {
    closures = await AdminClosuresApi.list();
    renderList();
  } catch (error) {
    showError(listEl, error);
  }
}

/* ---------- Ajout ---------- */

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const date = form.elements.date.value;
  const reason = form.elements.reason.value.trim();

  if (!date) { flash("Choisissez le jour de fermeture.", true); return; }
  if (date < today()) { flash("Ce jour est déjà passé : choisissez aujourd'hui ou une date future.", true); return; }

  addBtn.disabled = true;
  try {
    const created = await AdminClosuresApi.create({ date, reason: reason || null });
    flash(`Fermeture ajoutée : ${formatDate(parseDate(created.date))}${created.reason ? ` (${created.reason})` : ""}.`);
    form.reset();
    form.elements.date.min = today();
    loadClosures();
  } catch (error) {
    if (error.status === 409) error.message = "Ce jour est déjà déclaré comme fermé.";
    flash(error.message, true);
  } finally {
    addBtn.disabled = false;
  }
});

/* ---------- Suppression ---------- */

listEl.addEventListener("click", async (event) => {
  const deleteBtn = event.target.closest("[data-delete]");
  if (!deleteBtn) return;

  const closure = closures.find((c) => c.id === Number(deleteBtn.dataset.delete));
  const label = formatDate(parseDate(closure.date), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (!confirm(`Supprimer la fermeture du ${label} ? La Kfet sera de nouveau ouverte ce jour-là.`)) return;

  deleteBtn.disabled = true;
  try {
    await AdminClosuresApi.remove(closure.id);
    flash(`La Kfet est de nouveau ouverte le ${label}.`);
    loadClosures();
  } catch (error) {
    flash(error.message, true);
    deleteBtn.disabled = false;
  }
});

showPastEl.addEventListener("change", renderList);

// Page réservée aux admins (sinon <main> est remplacé par un message)
if (requireRole("admin")) {
  form.elements.date.min = today();
  showMockBanner();
  loadClosures();
}
