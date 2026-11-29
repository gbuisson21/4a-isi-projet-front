/* Page Admin > Produits : liste + création (POST), modification (PUT), stock (PUT …/stock)
 * et suppression (DELETE) sur /api/admin/products. Les appels passent par AdminProductsApi
 * (js/catalog-api.js). */

const LOW_STOCK = 5; // en dessous (ou égal), le stock est signalé comme faible

const listEl = document.getElementById("products");
const statsEl = document.getElementById("stats");
const searchEl = document.getElementById("search");
const filterEl = document.getElementById("filter");

const dialog = document.getElementById("product-dialog");
const form = document.getElementById("product-form");
const dialogTitle = document.getElementById("dialog-title");
const formErrorEl = document.getElementById("form-error");
const submitBtn = document.getElementById("submit-btn");

let products = [];
let editing = null; // produit en cours de modification, null = création

/* ---------- Liste ---------- */

const isOut = (p) => p.stock === 0;
const isLow = (p) => p.stock > 0 && p.stock <= LOW_STOCK;

const FILTERS = {
  all: () => true,
  available: (p) => !isOut(p),
  low: isLow,
  out: isOut,
};

function renderStats() {
  const stat = (value, label) => `<div class="stats__item"><span class="stats__value">${value}</span><span class="stats__label">${label}</span></div>`;
  statsEl.innerHTML =
    stat(products.length, "Produits") +
    stat(products.filter((p) => !isOut(p)).length, "Disponibles") +
    stat(products.filter(isLow).length, `Stock ≤ ${LOW_STOCK}`) +
    stat(products.filter(isOut).length, "Épuisés");
}

function stockBadge(product) {
  if (isOut(product)) return `<span class="badge badge--out">Épuisé</span>`;
  if (isLow(product)) return `<span class="badge badge--pending">Stock faible</span>`;
  return "";
}

function renderRow(product) {
  const name = escapeHtml(product.name);
  return `
    <article class="card admin-row product-row${isOut(product) ? " admin-row--past" : ""}">
      <div class="admin-row__main">
        <div class="admin-row__title">
          <span class="admin-row__name">${name}</span>
          ${stockBadge(product)}
        </div>
        <div class="admin-row__meta">Stock : ${product.stock}</div>
      </div>
      <span class="price admin-row__price">${formatPrice(product.price)}</span>
      <div class="admin-row__actions">
        <form class="stock-form" data-stock="${product.id}" novalidate>
          <input class="input input--stock" name="stock" type="number" min="0" step="1" value="${product.stock}" aria-label="Nouveau stock de ${name}">
          <button class="btn" type="submit">Stock</button>
        </form>
        <button class="btn" type="button" data-edit="${product.id}">Modifier</button>
        <button class="btn btn--danger" type="button" data-delete="${product.id}">Supprimer</button>
      </div>
    </article>`;
}

function renderList() {
  const query = searchEl.value.trim().toLowerCase();
  const filtered = products
    .filter(FILTERS[filterEl.value])
    .filter((p) => p.name.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

  listEl.innerHTML = filtered.length
    ? filtered.map(renderRow).join("")
    : `<p class="state">${products.length ? "Aucun produit ne correspond." : "Aucun produit. Créez le premier !"}</p>`;
}

function render() {
  renderStats();
  renderList();
}

async function loadProducts() {
  showLoading(listEl);
  try {
    products = await AdminProductsApi.list();
    render();
  } catch (error) {
    statsEl.innerHTML = "";
    showError(listEl, error);
  }
}

/** Remplace un produit de la liste par sa version renvoyée par l'API. */
function replaceProduct(updated) {
  products = products.map((p) => (p.id === updated.id ? updated : p));
  render();
}

/* ---------- Formulaire ---------- */

function openForm(product = null) {
  editing = product;
  dialogTitle.textContent = product ? "Modifier le produit" : "Nouveau produit";
  submitBtn.textContent = product ? "Enregistrer" : "Créer le produit";
  formErrorEl.hidden = true;

  form.elements.name.value = product?.name ?? "";
  form.elements.price.value = product?.price ?? "";
  form.elements.stock.value = product?.stock ?? 0;

  dialog.showModal();
  form.elements.name.focus();
}

function showFormError(message) {
  formErrorEl.textContent = message;
  formErrorEl.hidden = false;
}

/** Lit un stock saisi : entier ≥ 0, sinon null. */
function parseStock(value) {
  const stock = Number(value);
  return value !== "" && Number.isInteger(stock) && stock >= 0 ? stock : null;
}

/** Vérifications côté client, avant d'appeler l'API (le back revalide de toute façon). */
function readForm() {
  const body = {
    name: form.elements.name.value.trim(),
    price: parseFloat(form.elements.price.value),
    stock: parseStock(form.elements.stock.value),
  };
  if (!body.name) return [null, "Le nom est obligatoire."];
  if (Number.isNaN(body.price) || body.price <= 0) return [null, "Le prix doit être supérieur à 0."];
  if (body.stock === null) return [null, "Le stock doit être un nombre entier positif ou nul."];
  body.price = Math.round(body.price * 100) / 100;
  return [body, null];
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const [body, error] = readForm();
  if (error) { showFormError(error); return; }

  formErrorEl.hidden = true;
  submitBtn.disabled = true;
  try {
    if (editing === null) {
      const created = await AdminProductsApi.create(body);
      flash(`Produit « ${created.name} » créé.`);
    } else {
      // Le nom/prix et le stock sont deux routes différentes côté back
      let updated = editing;
      if (body.name !== editing.name || body.price !== editing.price) {
        updated = await AdminProductsApi.update(editing.id, { name: body.name, price: body.price });
      }
      if (body.stock !== editing.stock) {
        updated = await AdminProductsApi.setStock(editing.id, body.stock);
      }
      flash(`Produit « ${updated.name} » modifié.`);
    }
    dialog.close();
    loadProducts();
  } catch (err) {
    showFormError(err.message);
    // Le nom/prix a pu être enregistré avant l'échec du stock : on recharge la liste
    if (editing !== null) loadProducts();
  } finally {
    submitBtn.disabled = false;
  }
});

dialog.addEventListener("click", (event) => {
  // Bouton ✕ / Annuler, ou clic sur le fond
  if (event.target.closest("[data-close]") || event.target === dialog) dialog.close();
});

/* ---------- Actions de la liste ---------- */

// Mise à jour rapide du stock depuis la ligne
listEl.addEventListener("submit", async (event) => {
  const stockForm = event.target.closest("[data-stock]");
  if (!stockForm) return;
  event.preventDefault();

  const product = products.find((p) => p.id === Number(stockForm.dataset.stock));
  const stock = parseStock(stockForm.elements.stock.value);
  if (stock === null) {
    flash("Le stock doit être un nombre entier positif ou nul.", true);
    return;
  }
  if (stock === product.stock) return;

  const button = stockForm.querySelector("button");
  button.disabled = true;
  try {
    const updated = await AdminProductsApi.setStock(product.id, stock);
    replaceProduct(updated);
    flash(stock === 0
      ? `« ${updated.name} » est maintenant épuisé (indisponible à la réservation).`
      : `Stock de « ${updated.name} » mis à ${updated.stock}.`);
  } catch (error) {
    flash(error.message, true);
    button.disabled = false;
  }
});

listEl.addEventListener("click", async (event) => {
  const editBtn = event.target.closest("[data-edit]");
  const deleteBtn = event.target.closest("[data-delete]");

  if (editBtn) {
    openForm(products.find((p) => p.id === Number(editBtn.dataset.edit)));
    return;
  }

  if (deleteBtn) {
    const product = products.find((p) => p.id === Number(deleteBtn.dataset.delete));
    if (!confirm(`Supprimer le produit « ${product.name} » ? Il ne sera plus proposé à la carte.`)) return;
    deleteBtn.disabled = true;
    try {
      await AdminProductsApi.remove(product.id);
      flash(`Produit « ${product.name} » supprimé.`);
      loadProducts();
    } catch (error) {
      if (error.status === 409) error.message = `« ${product.name} » fait partie d'un menu : retirez-le d'abord des menus concernés (Admin › Menus).`;
      flash(error.message, true);
      deleteBtn.disabled = false;
    }
  }
});

document.getElementById("new-product").addEventListener("click", () => openForm());
searchEl.addEventListener("input", renderList);
filterEl.addEventListener("change", renderList);

// Page réservée aux admins (sinon <main> est remplacé par un message)
if (requireRole("admin")) {
  showMockBanner();
  loadProducts();
}
