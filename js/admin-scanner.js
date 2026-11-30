/* Scanner de QR code de la page Admin > Commandes (fenêtre #scan-dialog).
 *
 * Décodage : bibliothèque jsQR (js/vendor/jsQR.js, licence Apache-2.0), fonction globale `jsQR`.
 *  - caméra en direct : on copie régulièrement l'image de #scan-video dans un canvas et on
 *    la passe à jsQR (le navigateur n'autorise la caméra qu'en HTTPS ou sur localhost) ;
 *  - repli « Photo du QR » : une photo prise ou choisie sur l'appareil, décodée de la même façon.
 * Bouton « Simuler un scan » : seulement en mode démo (USE_MOCK.orders).
 *
 * Le QR contient le jeton du back : on lit le numéro de commande dedans pour afficher la commande,
 * puis « Valider » renvoie le jeton à POST /api/admin/orders/check (qui vérifie la signature).
 *
 * initScanner({ onValidate }) : onValidate(code) valide le retrait et renvoie la commande à jour.
 */

function initScanner({ onValidate }) {

  const scanDialog = document.getElementById("scan-dialog");
  const scanVideo = document.getElementById("scan-video");
  const scanPlaceholder = document.getElementById("scan-placeholder");
  const scanPlaceholderText = document.getElementById("scan-placeholder-text");
  const stepCamera = document.getElementById("scan-step-camera");
  const stepResult = document.getElementById("scan-step-result");
  const scanResultEl = document.getElementById("scan-result");
  const scanActionsEl = document.getElementById("scan-result-actions");
  let cameraStream = null;
  let scanTimer = null;
  const canvas = document.createElement("canvas");
  const canvasCtx = canvas.getContext("2d", { willReadFrequently: true });
  const SCAN_INTERVAL_MS = 150;
  const MAX_SCAN_WIDTH = 640; // on réduit les grandes images : plus rapide, et suffisant pour un QR

  /** Cherche un QR code dans une image (vidéo, photo…) ; renvoie son texte ou null. */
  function decodeImage(source, width, height) {
    const scale = Math.min(1, MAX_SCAN_WIDTH / width);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvasCtx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const { data } = canvasCtx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" })?.data || null;
  }

  /** Boucle de lecture de la caméra : s'arrête dès qu'un code est trouvé. */
  function scanLoop() {
    scanTimer = setTimeout(() => {
      if (!cameraStream) return;
      if (scanVideo.readyState >= scanVideo.HAVE_CURRENT_DATA && scanVideo.videoWidth) {
        const text = decodeImage(scanVideo, scanVideo.videoWidth, scanVideo.videoHeight);
        if (text) {
          onQrDecoded(text);
          return;
        }
      }
      scanLoop();
    }, SCAN_INTERVAL_MS);
  }
  let scannedCode = null; // contenu du dernier QR lu, renvoyé tel quel au back pour valider

  async function startCamera() {
    scanPlaceholder.hidden = false;
    scanPlaceholderText.textContent = "Activation de la caméra…";
    if (!navigator.mediaDevices?.getUserMedia) {
      scanPlaceholderText.textContent = window.isSecureContext
        ? "Caméra indisponible sur cet appareil ou ce navigateur. Utilisez « Photo du QR »."
        : "Caméra en direct disponible seulement en HTTPS ou sur localhost. Utilisez « Photo du QR ».";
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (!scanDialog.open || stepCamera.hidden) { stopCamera(); return; } // fermé ou scan simulé entre-temps
      scanVideo.srcObject = cameraStream;
      await scanVideo.play();
      scanPlaceholder.hidden = true;
      scanLoop();
    } catch (error) {
      scanPlaceholderText.textContent = error.name === "NotAllowedError"
        ? "Accès à la caméra refusé. Autorisez-le dans le navigateur, ou saisissez le numéro."
        : "Impossible d'activer la caméra.";
    }
  }

  function stopCamera() {
    clearTimeout(scanTimer);
    cameraStream?.getTracks().forEach((track) => track.stop());
    cameraStream = null;
    scanVideo.srcObject = null;
  }

  function showCameraStep() {
    stepCamera.hidden = false;
    stepResult.hidden = true;
    document.getElementById("scan-title").textContent = "Scanner un QR code";
    startCamera();
  }

  function openScanner() {
    scanDialog.showModal();
    showCameraStep();
  }

  /** À appeler par le décodeur quand un QR code est lu. */
  async function onQrDecoded(text) {
    stopCamera();
    stepCamera.hidden = true;
    stepResult.hidden = false;
    document.getElementById("scan-title").textContent = "Commande scannée";
    scanResultEl.innerHTML = `<p class="state">Recherche de la commande…</p>`;
    scanActionsEl.innerHTML = "";

    scannedCode = String(text).trim();
    const id = orderIdFromCode(scannedCode);
    let order = null;
    if (id) {
      try {
        order = (await OrderApi.adminList()).find((o) => o.id === id) ?? null;
      } catch (error) {
        renderScanError(escapeHtml(error.message));
        return;
      }
    }
    if (!order) {
      renderScanError(`Ce QR code ne correspond à aucune commande (${escapeHtml(String(text))}).`);
      return;
    }
    renderScanResult(order);
  }

  function renderScanError(message) {
    scanResultEl.innerHTML = `
      <div class="scan-result scan-result--warn">
        <div class="scan-result__head">
          <span class="scan-result__icon" aria-hidden="true">!</span>
          <p class="scan-result__title">Code inconnu</p>
        </div>
      </div>
      <p class="scan-result__warn">${message}</p>`;
    scanActionsEl.innerHTML = `
      <button class="btn" type="button" data-close>Fermer</button>
      <button class="btn btn--primary" type="button" data-rescan>Scanner un autre code</button>`;
  }

  function renderScanResult(order, justValidated = false) {
    const today = toIsoDate(new Date());
    const status = ORDER_STATUS[order.status] ?? { label: order.status, badge: "" };
    const lines = [...order.menus, ...order.products]
      .map((l) => `<li><span>${l.quantity} × ${escapeHtml(l.name)}</span><span>${formatPrice(l.unit_price * l.quantity)}</span></li>`)
      .join("");

    let notice = "";
    if (justValidated) notice = `<p class="scan-result__done">✓ Retrait validé. Encaissez ${formatPrice(order.total_price)}.</p>`;
    else if (order.status !== "pending") notice = `<p class="scan-result__warn">Cette commande a déjà été traitée (${status.label.toLowerCase()}).</p>`;
    else if (order.pickup_date !== today) notice = `<p class="scan-result__warn">Attention : retrait prévu le ${formatDate(parseDate(order.pickup_date))}, pas aujourd'hui.</p>`;

    const warn = !justValidated && (order.status !== "pending" || order.pickup_date !== today);
    scanResultEl.innerHTML = `
      <div class="scan-result ${warn ? "scan-result--warn" : ""}">
        <div class="scan-result__head">
          <span class="scan-result__icon" aria-hidden="true">${justValidated ? "✓" : warn ? "!" : "#"}</span>
          <div>
            <p class="scan-result__title">N°${order.id} · ${escapeHtml(order.user.username)}</p>
            <p class="scan-result__sub">Retrait ${formatDate(parseDate(order.pickup_date))} · <span class="badge ${status.badge}">${status.label}</span></p>
          </div>
        </div>
      </div>
      <ul class="reservation__lines">${lines}</ul>
      <div class="order-total"><span>À encaisser</span><span class="price">${formatPrice(order.total_price)}</span></div>
      ${notice}`;

    scanActionsEl.innerHTML = order.status === "pending"
      ? `<button class="btn" type="button" data-rescan>Annuler</button>
         <button class="btn btn--primary" type="button" data-validate="${order.id}">✓ Valider le retrait</button>`
      : `<button class="btn" type="button" data-close>Fermer</button>
         <button class="btn btn--primary" type="button" data-rescan>Scanner le suivant</button>`;
  }

  scanDialog.addEventListener("click", async (event) => {
    if (event.target.closest("[data-close]") || event.target === scanDialog) {
      scanDialog.close();
      return;
    }
    if (event.target.closest("[data-rescan]")) {
      showCameraStep();
      return;
    }
    const validateBtn = event.target.closest("[data-validate]");
    if (validateBtn) {
      validateBtn.disabled = true;
      try {
        const updated = await onValidate(scannedCode);
        renderScanResult(updated, true);
        flash(`Commande n°${updated.id} validée : ${formatPrice(updated.total_price)} à encaisser auprès de ${updated.user.username}.`);
      } catch (error) {
        renderScanError(escapeHtml(error.message));
      }
    }
  });
  scanDialog.addEventListener("close", stopCamera);

  // Démo : « scanne » le QR d'une commande à retirer (ou de n'importe quelle commande s'il n'y en a plus).
  // Seulement en simulation : avec le vrai back, seul le client peut obtenir le jeton de sa commande.
  const simulateBtn = document.getElementById("simulate-scan");
  simulateBtn.hidden = !USE_MOCK.orders;
  simulateBtn.addEventListener("click", async () => {
    const all = await OrderApi.adminList().catch(() => []);
    const pending = all.filter((o) => o.status === "pending");
    const pendingToday = pending.filter((o) => o.pickup_date === toIsoDate(new Date()));
    const pool = pendingToday.length ? pendingToday : pending.length ? pending : all;
    const order = pool[Math.floor(Math.random() * pool.length)];
    onQrDecoded(`KFET-RES-${order?.id ?? 0}`);
  });

  // Repli : décoder une photo du QR code (prise avec l'appareil ou choisie dans la galerie)
  const photoInput = document.getElementById("scan-photo");
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files[0];
    photoInput.value = ""; // pour pouvoir reprendre la même photo
    if (!file) return;
    let text = null;
    try {
      const bitmap = await createImageBitmap(file);
      text = decodeImage(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
    } catch { /* image illisible */ }
    if (text) {
      onQrDecoded(text);
    } else {
      stopCamera();
      stepCamera.hidden = true;
      stepResult.hidden = false;
      renderScanError("Aucun QR code trouvé sur cette photo. Cadrez le code de plus près, bien net.");
    }
  });

  document.getElementById("open-scanner").addEventListener("click", openScanner);
}
