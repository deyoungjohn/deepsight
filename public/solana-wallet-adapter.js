/**
 * Zero-dependency Solana Wallet Standard + Legacy Provider Adapter
 * Implements the official Wallet Standard discovery protocol (`wallet-standard:app-ready` /
 * `wallet-standard:register-wallet`) so ALL Solana wallets (Phantom, Solflare, Backpack,
 * Jupiter, OKX, Coinbase, Trust, Brave, Glow, Magic Eden, Bitget, Exodus, Coin98, etc.)
 * are automatically discovered and connectable in one unified modal.
 */

const registeredStandardWallets = new Map();
let discoveryInitialized = false;
let connectedSession = null;

function isSolanaWallet(wallet) {
  if (!wallet || typeof wallet !== "object") return false;
  const chains = Array.isArray(wallet.chains) ? wallet.chains : [];
  const features = wallet.features && typeof wallet.features === "object" ? wallet.features : {};
  const hasSolanaChain = chains.some((c) => typeof c === "string" && c.startsWith("solana:"));
  const hasSolanaFeature = Object.keys(features).some((k) => k.startsWith("solana:"));
  const hasConnect = typeof features["standard:connect"]?.connect === "function";
  return hasConnect && (hasSolanaChain || hasSolanaFeature);
}

function registerStandardWallet(...wallets) {
  for (const w of wallets) {
    if (!isSolanaWallet(w)) continue;
    const key = String(w.name || "").trim().toLowerCase();
    if (!key) continue;
    registeredStandardWallets.set(key, w);
  }
  return () => {
    for (const w of wallets) {
      const key = String(w?.name || "").trim().toLowerCase();
      if (key && registeredStandardWallets.get(key) === w) {
        registeredStandardWallets.delete(key);
      }
    }
  };
}

export function initSolanaWalletStandard() {
  if (discoveryInitialized || typeof window === "undefined") return;
  discoveryInitialized = true;

  const api = Object.freeze({ register: registerStandardWallet });

  window.addEventListener("wallet-standard:register-wallet", (event) => {
    try {
      const cb = event?.detail;
      if (typeof cb === "function") cb(api);
    } catch (_) {}
  });

  try {
    window.dispatchEvent(
      new CustomEvent("wallet-standard:app-ready", {
        detail: api,
        bubbles: false,
        cancelable: false,
      })
    );
  } catch (_) {}
}

// Kick off discovery immediately on module load so wallets registering early are captured
initSolanaWalletStandard();

const POPULAR_SOLANA_WALLETS = [
  { id: "phantom", name: "Phantom", url: "https://phantom.app/", badge: "PH" },
  { id: "solflare", name: "Solflare", url: "https://solflare.com/", badge: "SF" },
  { id: "backpack", name: "Backpack", url: "https://backpack.app/", badge: "BP" },
  { id: "okx wallet", name: "OKX Wallet", url: "https://www.okx.com/web3", badge: "OK" },
  { id: "coinbase wallet", name: "Coinbase Wallet", url: "https://www.coinbase.com/wallet", badge: "CB" },
  { id: "trust wallet", name: "Trust Wallet", url: "https://trustwallet.com/", badge: "TW" },
  { id: "brave wallet", name: "Brave Wallet", url: "https://brave.com/wallet/", badge: "BR" },
  { id: "glow", name: "Glow", url: "https://glow.app/", badge: "GL" },
];

function getLegacyProviders() {
  if (typeof window === "undefined") return [];
  const candidates = [
    { name: "Phantom", provider: window.phantom?.solana, badge: "PH" },
    { name: "Solflare", provider: window.solflare, badge: "SF" },
    { name: "Backpack", provider: window.backpack?.solana || window.xnft?.solana, badge: "BP" },
    { name: "OKX Wallet", provider: window.okxwallet?.solana, badge: "OK" },
    { name: "Coinbase Wallet", provider: window.coinbaseSolana, badge: "CB" },
    { name: "Trust Wallet", provider: window.trustwallet?.solana, badge: "TW" },
    { name: "Glow", provider: window.glowSolana, badge: "GL" },
    { name: "Magic Eden", provider: window.magicEden?.solana, badge: "ME" },
    { name: "Brave Wallet", provider: window.braveSolana, badge: "BR" },
    { name: "Bitget Wallet", provider: window.bitkeep?.solana, badge: "BG" },
    { name: "Exodus", provider: window.exodus?.solana, badge: "EX" },
    { name: "Coin98", provider: window.coin98?.sol, badge: "C9" },
  ];

  const found = [];
  for (const c of candidates) {
    if (c.provider && typeof c.provider.connect === "function") {
      found.push(c);
    }
  }

  // Generic window.solana fallback if no specific provider matched it
  if (window.solana && typeof window.solana.connect === "function") {
    const already = found.some((f) => f.provider === window.solana);
    if (!already) {
      const name = window.solana.isPhantom
        ? "Phantom"
        : window.solana.isSolflare
          ? "Solflare"
          : window.solana.isBackpack
            ? "Backpack"
            : window.solana.isBraveWallet
              ? "Brave Wallet"
              : "Solana Wallet";
      found.push({ name, provider: window.solana, badge: "SL" });
    }
  }

  return found;
}

export function getDetectedSolanaWallets() {
  initSolanaWalletStandard();
  const byKey = new Map();

  const disconnectMatchingLegacy = async (walletName) => {
    const lower = String(walletName || "").toLowerCase();
    for (const leg of getLegacyProviders()) {
      if (lower.includes(leg.name.toLowerCase()) || leg.name.toLowerCase().includes(lower)) {
        try {
          await leg.provider?.disconnect?.();
        } catch (_) {}
      }
    }
  };

  // 1. Official Wallet Standard wallets (preferred)
  for (const [key, w] of registeredStandardWallets.entries()) {
    byKey.set(key, {
      id: key,
      name: w.name,
      icon: typeof w.icon === "string" ? w.icon : "",
      standard: true,
      wallet: w,
      connect: async () => {
        // Always clear any prior connected session & revoke stale silent state first
        if (connectedSession) {
          await disconnectSolanaWallet();
        }
        try {
          await w.features["standard:disconnect"]?.disconnect?.();
        } catch (_) {}
        await disconnectMatchingLegacy(w.name);

        const res = await w.features["standard:connect"].connect({ silent: false });
        const acct = res?.accounts?.[0] || w.accounts?.[0];
        const address = acct?.address;
        if (!address) throw new Error(`${w.name} did not return a Solana account address.`);
        connectedSession = {
          id: key,
          name: w.name,
          icon: typeof w.icon === "string" ? w.icon : "",
          address,
          wallet: w,
          account: acct,
          standard: true,
          disconnect: async () => {
            try {
              await w.features["standard:disconnect"]?.disconnect?.();
            } catch (_) {}
            await disconnectMatchingLegacy(w.name);
            connectedSession = null;
          },
        };
        try {
          window.dispatchEvent(new CustomEvent("deepsight:wallet-change", { detail: connectedSession }));
        } catch (_) {}
        return connectedSession;
      },
    });
  }

  // 2. Legacy injected providers (deduplicated against Wallet Standard)
  for (const leg of getLegacyProviders()) {
    const key = leg.name.toLowerCase();
    if (byKey.has(key)) continue;
    byKey.set(key, {
      id: key,
      name: leg.name,
      icon: "",
      badge: leg.badge,
      standard: false,
      provider: leg.provider,
      connect: async () => {
        if (connectedSession) {
          await disconnectSolanaWallet();
        }
        try {
          await leg.provider.disconnect?.();
        } catch (_) {}
        const res = await leg.provider.connect({ onlyIfTrusted: false });
        const pk = res?.publicKey || leg.provider.publicKey;
        const address = typeof pk?.toBase58 === "function" ? pk.toBase58() : pk?.toString?.();
        if (!address) throw new Error(`${leg.name} did not return a Solana public key.`);
        connectedSession = {
          id: key,
          name: leg.name,
          icon: "",
          address,
          provider: leg.provider,
          standard: false,
          disconnect: async () => {
            try {
              await leg.provider.disconnect?.();
            } catch (_) {}
            connectedSession = null;
          },
        };
        try {
          window.dispatchEvent(new CustomEvent("deepsight:wallet-change", { detail: connectedSession }));
        } catch (_) {}
        return connectedSession;
      },
    });
  }

  return Array.from(byKey.values());
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes) {
  if (!bytes || !bytes.length) return "";
  if (typeof bytes === "string") return bytes;
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let digits = [0];
  for (let i = 0; i < arr.length; i++) {
    let carry = arr[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (let i = 0; i < arr.length && arr[i] === 0; i++) out += "1";
  for (let i = digits.length - 1; i >= 0; i--) out += BASE58_ALPHABET[digits[i]];
  return out;
}

function base64ToUint8Array(b64) {
  const bin = atob(String(b64 || "").trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function signAndSendSolanaTransaction(base64Tx) {
  if (!connectedSession) {
    throw new Error("Connect a Solana wallet first to sign this transaction.");
  }
  const txBytes = base64ToUint8Array(base64Tx);

  // 1. Wallet Standard: solana:signAndSendTransaction
  if (connectedSession.wallet && connectedSession.account) {
    const sendFeat = connectedSession.wallet.features?.["solana:signAndSendTransaction"];
    if (sendFeat && typeof sendFeat.signAndSendTransaction === "function") {
      const res = await sendFeat.signAndSendTransaction({
        transaction: txBytes,
        account: connectedSession.account,
        chain: "solana:mainnet",
      });
      const first = Array.isArray(res) ? res[0] : res;
      const sig = first?.signature ? encodeBase58(first.signature) : "";
      return { signature: sig || null, signedOnly: false };
    }
    const signFeat = connectedSession.wallet.features?.["solana:signTransaction"];
    if (signFeat && typeof signFeat.signTransaction === "function") {
      await signFeat.signTransaction({
        transaction: txBytes,
        account: connectedSession.account,
        chain: "solana:mainnet",
      });
      return { signature: null, signedOnly: true };
    }
  }

  // 2. Legacy injected provider fallback
  const prov = connectedSession.provider;
  if (prov && typeof prov.request === "function") {
    const res = await prov.request({
      method: "signAndSendTransaction",
      params: { message: base64Tx },
    });
    return { signature: res?.signature || null, signedOnly: false };
  }

  throw new Error(`${connectedSession.name || "Connected wallet"} does not expose a Solana transaction signing interface.`);
}

export function getConnectedSolanaWallet() {
  return connectedSession;
}

export async function disconnectSolanaWallet() {
  if (connectedSession?.disconnect) {
    try {
      await connectedSession.disconnect();
    } catch (_) {}
  }
  // Sweep every registered Wallet Standard wallet & legacy provider so no stale session lingers
  for (const w of registeredStandardWallets.values()) {
    try {
      await w.features["standard:disconnect"]?.disconnect?.();
    } catch (_) {}
  }
  for (const leg of getLegacyProviders()) {
    try {
      await leg.provider?.disconnect?.();
    } catch (_) {}
  }
  try {
    localStorage.removeItem("deepsight_connected_wallet");
    sessionStorage.removeItem("deepsight_connected_wallet");
  } catch (_) {}
  connectedSession = null;
  try {
    window.dispatchEvent(new CustomEvent("deepsight:wallet-change", { detail: null }));
  } catch (_) {}
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Opens a Solana Wallet Standard adapter modal listing all detected Solana wallets
 * plus install links for popular wallets not yet installed.
 */
export function openSolanaWalletModal({ onConnect, onDisconnect } = {}) {
  // Remove any stale modal
  document.getElementById("solana-wallet-modal-backdrop")?.remove();

  const detected = getDetectedSolanaWallets();

  const dialog = document.createElement("dialog");
  dialog.id = "solana-wallet-modal-backdrop";
  dialog.className = "sw-modal-dialog";
  dialog.setAttribute("closedby", "any");
  dialog.setAttribute("aria-labelledby", "sw-modal-title");

  const safeWalletIconSrc = (raw) => {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^https:\/\//i.test(s)) return s;
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
    return "";
  };

  const detectedHtml =
    detected.length > 0
      ? detected
          .map(
            (w) => {
              const iconSrc = safeWalletIconSrc(w.icon);
              return `
          <button type="button" class="sw-wallet-row" data-sw-wallet="${escapeHtml(w.id)}">
            <span class="sw-wallet-left">
              ${
                iconSrc
                  ? `<img src="${escapeHtml(iconSrc)}" alt="" class="sw-wallet-icon" />`
                  : `<span class="sw-wallet-monogram">${escapeHtml(w.badge || w.name.slice(0, 2).toUpperCase())}</span>`
              }
              <span class="sw-wallet-name">${escapeHtml(w.name)}</span>
            </span>
            <span class="sw-wallet-badge is-detected">Detected</span>
          </button>`;
            }
          )
          .join("")
      : `<div class="sw-empty-note">No Solana browser wallets detected. Paste any Solana address or .sol domain directly into the audit bar.</div>`;

  const connectedBanner = connectedSession
    ? `
      <div class="sw-connected-bar">
        <span>Connected: <strong>${escapeHtml(connectedSession.name)}</strong> (${escapeHtml(connectedSession.address.slice(0, 4))}…${escapeHtml(connectedSession.address.slice(-4))})</span>
        <button type="button" class="sw-disconnect-btn" id="sw-btn-disconnect">Disconnect</button>
      </div>`
    : "";

  dialog.innerHTML = `
    <div class="sw-modal-card">
      <div class="sw-modal-head">
        <div>
          <h1 id="sw-modal-title" class="sw-modal-title">Connect Solana Wallet</h1>
          <p class="sw-modal-sub">Solana Wallet Standard · Auto-detects all installed wallets</p>
        </div>
        <button type="button" class="sw-modal-close" autofocus aria-label="Close wallet selector">✕</button>
      </div>
      ${connectedBanner}
      <div id="sw-modal-error" class="sw-modal-error hidden"></div>
      <div class="sw-section-label">Installed Wallets (${detected.length})</div>
      <div class="sw-wallet-list">${detectedHtml}</div>
    </div>
  `;

  const close = () => {
    if (dialog.open) dialog.close();
  };

  dialog.addEventListener("close", () => {
    dialog.returnValue = "";
    dialog.remove();
  });

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = isOutside(e);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e)) close();
    });
  }

  dialog.querySelector(".sw-modal-close")?.addEventListener("click", close);

  const disconnectBtn = dialog.querySelector("#sw-btn-disconnect");
  disconnectBtn?.addEventListener("click", async () => {
    disconnectBtn.disabled = true;
    disconnectBtn.textContent = "Disconnecting…";
    await disconnectSolanaWallet();
    // Keep the wallet selector sheet open so the user can immediately connect another wallet
    dialog.querySelector(".sw-connected-bar")?.remove();
    const errBox = dialog.querySelector("#sw-modal-error");
    if (errBox) {
      errBox.textContent = "Wallet disconnected. Select any wallet below to connect.";
      errBox.classList.remove("hidden");
      errBox.style.borderColor = "var(--border-strong)";
      errBox.style.color = "var(--muted)";
      errBox.style.background = "var(--surface-2)";
    }
    if (typeof onDisconnect === "function") onDisconnect();
  });

  const errEl = dialog.querySelector("#sw-modal-error");
  dialog.querySelectorAll("[data-sw-wallet]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-sw-wallet");
      const entry = detected.find((w) => w.id === id);
      if (!entry) return;
      if (errEl) {
        errEl.classList.add("hidden");
        errEl.textContent = "";
      }
      btn.disabled = true;
      const badge = btn.querySelector(".sw-wallet-badge");
      if (badge) badge.textContent = "Connecting…";
      try {
        const session = await entry.connect();
        close();
        if (typeof onConnect === "function") onConnect(session);
      } catch (err) {
        btn.disabled = false;
        if (badge) badge.textContent = "Detected";
        if (errEl) {
          errEl.textContent = err?.message || `Failed to connect ${entry.name}.`;
          errEl.classList.remove("hidden");
        }
      }
    });
  });

  document.body.appendChild(dialog);
  dialog.showModal();
}
