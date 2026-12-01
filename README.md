# 4a-isi-projet-front

Front-end de la Kfet (HTML / CSS / JavaScript sans framework ni build), servi par le back FastAPI.

## Lancer

Le back sert le front : lancer le back (`uvicorn app.main:app --reload` dans `4a-isi-projet-back`) puis ouvrir <http://localhost:8000/>.

L'adresse de l'API est choisie dans `js/api.js` : `/api` quand la page est servie par FastAPI (port 8000), `http://localhost:8000/api` sinon (Live Server…, ce qui demande d'activer `CORSMiddleware` côté back).

Comptes de test (créés par `4a-isi-projet-db/data.sql`) : `admin` / `admin1234`, `alice` / `alice1234`, `bob` / `bob1234`, `chloe` / `chloe1234` (bloqué).

## Ce que le front attend du back, en plus d'`API.md`

| Besoin | Utilisé par | État |
|---|---|---|
| `GET /api/admin/users` → `User[]` | Admin › Comptes | ✅ ajouté au back et à `API.md` |
| `GET /api/menus` avec `date` **optionnel** | Page Menus (filtre « Tous »), Admin › Menus | ✅ fait |
| `GET /api/admin/closures` → `Closure[]` (avec les `id`) | Admin › Fermetures | ✅ ajouté au back et à `API.md` |
| `GET /api/user/orders/{id}/token` → jeton signé | QR code de retrait (`js/qrcode.js`), vérifié par `POST /api/admin/orders/check` | ✅ fait |
| `POST /api/admin/orders/{id}/no-show` | Bouton « Non venue » (Admin › Commandes) | ✅ fait (statut `cancelled` = « Non retirée ») |

## QR code de retrait

- Génération : bibliothèque [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (licence MIT), copiée dans `js/vendor/qrcode-generator.js`.
- Lecture au comptoir : bibliothèque [jsQR](https://github.com/cozmo/jsQR) (licence Apache-2.0), copiée dans `js/vendor/jsQR.js`. La caméra en direct ne fonctionne qu'en HTTPS ou sur `localhost` ; sinon, bouton « Photo du QR », ou coller le code de retrait affiché sous le QR.

## Organisation du code

Toutes les pages chargent les mêmes scripts communs, dans cet ordre, puis le script de la page :

| Fichier | Rôle |
|---|---|
| `js/api.js` | Adresse de l'API, client HTTP `api()`, `ApiError`, gestion unique du 401 (session expirée) |
| `js/utils.js` | Formats (prix, dates), helpers DOM, `flash()`, affichage des menus |
| `js/auth.js` | Session, `AuthApi`, `requireRole()`, `loginUrl()` |
| `js/catalog-api.js` | `ProductsApi`, `MenusApi`, `PlanningApi`, `ClosuresApi` (lecture publique et gestion admin) |
| `js/orders-api.js` | `OrderApi`, statuts de commande (`ORDER_STATUS`) |
| `js/cart.js` | Panier, boutons « Ajouter », fenêtre de réservation |
| `js/layout.js` | En-tête et sous-menu admin (générés, une seule source) |

Scripts spécifiques : `js/qrcode.js` (QR des réservations), `js/admin-scanner.js` (scanner de la page Admin › Commandes), les bibliothèques de `js/vendor/`, et un script par page (`planning.js`, `menus.js`, …).

Règles suivies :

- **Les pages n'appellent jamais `api()` directement** : uniquement `ProductsApi`, `MenusApi`, `PlanningApi`, `ClosuresApi`, `AuthApi`, `OrderApi`, qui regroupent les routes et leurs formats.
- **Le 401 est géré une seule fois** (`handleAuthError` dans `api.js`) : la session est vidée et l'utilisateur renvoyé vers la connexion. Les routes où un 401 a un autre sens (connexion, ancien mot de passe faux) passent `handleAuth: false`.
- **Tout texte venant de l'API passe par `escapeHtml()`** avant d'être inséré dans la page.
- **Les droits côté front ne servent qu'à l'affichage** (`requireRole`) : le back doit vérifier le rôle sur chaque route admin.
