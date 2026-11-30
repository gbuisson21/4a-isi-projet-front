/* QR code de retrait d'une réservation.
 *
 * Le contenu du QR est le jeton signé fourni par le back (OrderApi.token(id) ->
 * GET /api/user/orders/{id}/token). Au comptoir, l'admin le scanne (js/admin-scanner.js)
 * et le renvoie tel quel à POST /api/admin/orders/check, qui vérifie la signature.
 *
 * Génération : bibliothèque qrcode-generator (js/vendor/qrcode-generator.js, licence MIT),
 * qui définit la fonction globale `qrcode`. À charger AVANT ce fichier.
 */

/** Le texte ressemble-t-il à un jeton JWT (« xxx.yyy.zzz ») ? */
function isJwt(text) {
  return /^[\w-]+\.[\w-]+\.[\w-]+$/.test(String(text).trim());
}

/**
 * Numéro de commande contenu dans un code scanné ou saisi (ou null) :
 *  - jeton du back : on lit le champ `sub` du JWT (simple lecture pour afficher la commande,
 *    la signature n'est vérifiée que par le back au moment de valider) ;
 *  - jeton simulé « KFET-RES-12 », « n°12 » ou « 12 ».
 */
function orderIdFromCode(text) {
  const code = String(text).trim();
  if (isJwt(code)) {
    try {
      const payload = code.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const id = Number(JSON.parse(atob(payload)).sub);
      return Number.isInteger(id) && id > 0 ? id : null;
    } catch {
      return null;
    }
  }
  const match = code.match(/^(?:KFET-RES-|n°\s*)?(\d+)$/i);
  return match ? Number(match[1]) : null;
}

/** Renvoie le SVG (chaîne) du QR code encodant `text`. */
function qrCodeSvg(text, label = "QR code") {
  // typeNumber 0 = taille choisie automatiquement selon la longueur du texte.
  // Correction d'erreur « L » : QR moins dense, plus facile à lire sur un écran de téléphone.
  const qr = qrcode(0, "L");
  qr.addData(String(text));
  qr.make();

  const n = qr.getModuleCount();
  const margin = 4; // zone blanche obligatoire autour du code (4 modules)
  let path = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) path += `M${x + margin} ${y + margin}h1v1h-1z`;
    }
  }

  const total = n + 2 * margin;
  return `<svg class="qr" viewBox="0 0 ${total} ${total}" role="img" aria-label="${escapeHtml(label)}" shape-rendering="crispEdges">
    <rect width="${total}" height="${total}" fill="#fff"/>
    <path d="${path}" fill="currentColor"/>
  </svg>`;
}
