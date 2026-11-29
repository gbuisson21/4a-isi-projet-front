# 4a-isi-projet-front

Front-end de la Kfet (HTML / CSS / JavaScript sans framework ni build), servi par le back FastAPI.

## Lancer

Le back sert le front : lancer le back (`uvicorn app.main:app --reload` dans `4a-isi-projet-back`) puis ouvrir <http://localhost:8000/>.

## Données simulées et branchement du back

Tant que les routes ne sont pas toutes codées côté back, les données sont **simulées dans le navigateur** (`js/mock.js`), en respectant le contrat de `API.md` : mêmes formats, mêmes codes d'erreur. Un bandeau « Mode démo » le signale.

Le choix se fait par domaine dans `js/api.js` :

```js
const USE_MOCK = {
  catalog: false,      // produits, menus et planning en lecture (pages publiques)
  catalogAdmin: false, // pages Admin › Menus, Produits et Fermetures
  auth: false,         // inscription, connexion, profil, comptes (admin)
  orders: true,        // réservations (utilisateur + admin) : pas encore de routes côté back
};
```

Passer un domaine à `false` dès que ses routes sont prêtes côté back. **`catalogAdmin` doit avoir la même valeur que `auth`** : la simulation et le vrai back ne reconnaissent chacun que leurs propres jetons.

Avec `orders: true` et `auth: false`, les réservations ne sont pas simulées : les pages concernées (Réservations, Admin › Commandes, bouton « Réserver ») affichent « réservations pas encore disponibles », sans déconnecter l'utilisateur. En simulé, les produits et fermetures modifiés depuis l'admin restent en mémoire (perdus au rechargement). Pour une démo complète en simulé, remettre `catalog`, `catalogAdmin`, `auth` et `orders` à `true`.

⚠️ Avec `catalog: false` et `orders: true`, le panier contient de vrais produits mais la réservation simulée les cherche dans les données de démo : une commande peut échouer (404) ou viser un autre produit. Pour tester les réservations, garder `catalog` et `orders` sur la même valeur.

Quand tout est à `false`, `js/mock.js` peut être supprimé, avec sa balise `<script>` dans chaque page.

Comptes de démo :

- **simulation** (`auth: true`) : `admin` / `admin1234`, `alice` / `alice1234`, `bob` / `bob12345`, `chloe` / `chloe1234` (bloqué), `dylan` / `dylan1234` ;
- **vrai back** (`auth: false`, comptes de `4a-isi-projet-db/data.sql`) : `admin` / `admin1234`, `alice` / `alice1234`, `bob` / `bob1234`, `chloe` / `chloe1234` (bloqué).

## Ce que le front attend du back, en plus d'`API.md`

| Besoin | Utilisé par | État |
|---|---|---|
| `GET /api/admin/users` → `User[]` | Admin › Comptes | ✅ ajouté au back et à `API.md` |
| `GET /api/menus` avec `date` **optionnel** | Page Menus (filtre « Tous »), Admin › Menus | ✅ fait |
| `GET /api/admin/closures` → `Closure[]` (avec les `id`) | Admin › Fermetures | ✅ ajouté au back et à `API.md` |
| Champ `validation_token` dans `Reservation` | QR code de retrait (`js/qrcode.js`) | ❌ absent : un faux QR est généré à partir du numéro de commande en attendant |

## Organisation du code

Toutes les pages chargent les mêmes scripts communs, dans cet ordre, puis le script de la page :

| Fichier | Rôle |
|---|---|
| `js/api.js` | Configuration (`USE_MOCK`), client HTTP `api()`, `ApiError`, gestion unique du 401 (session expirée) |
| `js/utils.js` | Formats (prix, dates), helpers DOM, `flash()`, affichage des menus |
| `js/mock.js` | **Simulation du back** (données de démo + faux services) |
| `js/auth.js` | Session, `AuthApi`, `requireRole()`, `loginUrl()` |
| `js/catalog-api.js` | `ProductsApi`, `MenusApi`, `PlanningApi` (public) ; `AdminProductsApi`, `AdminMenusApi`, `AdminClosuresApi` (admin) |
| `js/orders-api.js` | `OrderApi`, statuts de commande (`ORDER_STATUS`) |
| `js/cart.js` | Panier, boutons « Ajouter », fenêtre de réservation |
| `js/layout.js` | En-tête et sous-menu admin (générés, une seule source) |

Scripts spécifiques : `js/qrcode.js` (QR des réservations), `js/admin-scanner.js` (scanner de la page Admin › Commandes), et un script par page (`planning.js`, `menus.js`, …).

Règles suivies :

- **Les pages n'appellent jamais `api()` ni `mock.js` directement** : uniquement `ProductsApi`, `MenusApi`, `PlanningApi`, `AdminProductsApi`, `AdminMenusApi`, `AdminClosuresApi`, `AuthApi`, `OrderApi`. Chaque service a une version réelle et une version simulée de même forme.
- **Le 401 est géré une seule fois** (`handleAuthError` dans `api.js`) : la session est vidée et l'utilisateur renvoyé vers la connexion. Les routes où un 401 a un autre sens (connexion, ancien mot de passe faux) passent `handleAuth: false`.
- **Tout texte venant de l'API passe par `escapeHtml()`** avant d'être inséré dans la page.
- **Les droits côté front ne servent qu'à l'affichage** (`requireRole`) : le back doit vérifier le rôle sur chaque route admin.
