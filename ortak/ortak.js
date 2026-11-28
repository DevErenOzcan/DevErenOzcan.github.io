/* Kariyer arşivi sayfalarının ortak kodu: API istemcisi, oturum, passkey, güvenli Markdown.
   Oturum tokeni yalnız bu sekmenin sessionStorage'ında durur; sekme kapanınca biter. Çerez kullanılmaz. */
"use strict";
const API = String(window.ARSIV_API || "").replace(/\/+$/, "");
const SRC = { gemini: "Gemini", chatgpt: "ChatGPT", antigravity: "Antigravity", "claude-sirket": "Şirket Claude", "claude-kisisel": "Kişisel Claude", "claude-web": "Claude web" };
const AY = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fdt = (iso, withTime = true) => { const d = iso.slice(0, 10).split("-"); return (+d[2]) + " " + AY[+d[1] - 1] + " " + d[0] + (withTime ? " " + iso.slice(11, 16) : ""); };
const ftime = (iso) => (iso || "").slice(11, 16);
const fsec = (t) => (t ? fdt(new Date(t * 1000 + 3 * 3600e3).toISOString()) : "—"); // saniye -> İstanbul saati
const $ = (s, r = document) => r.querySelector(s);

const KEY = "arsivOturum";
const session = {
  get() {
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
      return s && s.expires_at * 1000 > Date.now() + 30e3 ? s : null;
    } catch (e) { return null; }
  },
  set(s) { try { sessionStorage.setItem(KEY, JSON.stringify({ token: s.token, expires_at: s.expires_at, at: Math.floor(Date.now() / 1000) })); } catch (e) {} },
  clear() { try { sessionStorage.removeItem(KEY); } catch (e) {} },
};

class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function api(path, { method = "GET", body, auth = true } = {}) {
  if (!API || /HESAP-ADIN/.test(API)) throw new ApiError(0, "Arşiv API adresi henüz ayarlanmadı (ortak/config.js).");
  const h = {};
  if (body !== undefined) h["Content-Type"] = "application/json";
  const s = session.get();
  if (auth && s) h.Authorization = "Bearer " + s.token;
  let r;
  try {
    r = await fetch(API + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
  } catch (e) { throw new ApiError(0, "Arşive ulaşılamadı."); }
  let d = null;
  try { d = await r.json(); } catch (e) {}
  if (!r.ok) {
    if (r.status === 401 && auth && s) session.clear();
    throw new ApiError(r.status, (d && d.error) || "HTTP " + r.status);
  }
  return d;
}

// Panel sayfaları: oturum yoksa giriş ekranına, dönüş adresiyle.
function requireLogin() {
  if (session.get()) return true;
  location.replace("/giris/?geri=" + encodeURIComponent(location.pathname + location.hash));
  return false;
}
// Panelde bir istek 401 dönerse oturum bitmiştir.
function onAuthError(e) {
  if (e && e.status === 401) { session.clear(); requireLogin(); return true; }
  return false;
}
// Yalnız sitenin kendi sayfalarına dönülür.
function safeBack(p) {
  return typeof p === "string" && /^\/(panel|timeline)\/[^\s\\]*$/.test(p) && !p.startsWith("//") ? p : "/panel/";
}

// ---- passkey (WebAuthn) ----
const b64u = {
  enc(buf) { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  dec(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(s + "===".slice((s.length + 3) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer; },
};
const passkey = {
  supported: () => !!(window.PublicKeyCredential && navigator.credentials),
  async create(o) {
    const pk = PublicKeyCredential.parseCreationOptionsFromJSON ? PublicKeyCredential.parseCreationOptionsFromJSON(o) : {
      ...o, challenge: b64u.dec(o.challenge), user: { ...o.user, id: b64u.dec(o.user.id) },
      excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: b64u.dec(c.id) })),
    };
    const c = await navigator.credentials.create({ publicKey: pk });
    if (c.toJSON) return c.toJSON();
    return {
      id: c.id, rawId: b64u.enc(c.rawId), type: c.type, authenticatorAttachment: c.authenticatorAttachment || undefined,
      clientExtensionResults: c.getClientExtensionResults(),
      response: { clientDataJSON: b64u.enc(c.response.clientDataJSON), attestationObject: b64u.enc(c.response.attestationObject), transports: c.response.getTransports ? c.response.getTransports() : [] },
    };
  },
  async get(o) {
    const pk = PublicKeyCredential.parseRequestOptionsFromJSON ? PublicKeyCredential.parseRequestOptionsFromJSON(o) : {
      ...o, challenge: b64u.dec(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: b64u.dec(c.id) })),
    };
    const c = await navigator.credentials.get({ publicKey: pk });
    if (c.toJSON) return c.toJSON();
    return {
      id: c.id, rawId: b64u.enc(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(),
      response: {
        clientDataJSON: b64u.enc(c.response.clientDataJSON), authenticatorData: b64u.enc(c.response.authenticatorData),
        signature: b64u.enc(c.response.signature), userHandle: c.response.userHandle ? b64u.enc(c.response.userHandle) : undefined,
      },
    };
  },
};
// Passkey iletişim kutusu kapatıldığında ya da süre dolduğunda tarayıcı NotAllowedError verir.
const passkeyMsg = (e) => (e && e.name === "NotAllowedError" ? "Passkey işlemi iptal edildi ya da süresi doldu." : (e && e.message) || String(e));

async function login() {
  const { challengeId, options } = await api("/api/auth/login/options", { method: "POST", body: {}, auth: false });
  const response = await passkey.get(options);
  const s = await api("/api/auth/login/verify", { method: "POST", body: { challengeId, response }, auth: false });
  session.set(s);
  return s;
}

async function logout() {
  try { await api("/api/auth/logout", { method: "POST", body: {} }); } catch (e) {}
  session.clear();
  location.replace("/timeline/");
}

// ---- Markdown (sohbet metinleri; önce kaçışlanır, sonra sınırlı biçim eklenir) ----
function inline(t) {
  t = t.replace(/`([^`]+)`/g, (_, c) => "\u0000" + c + "\u0001");
  t = t.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");
  t = t.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" rel="noreferrer noopener" target="_blank">$1</a>');
  t = t.replace(/\[MASKELENDİ:([^\]]+)\]/g, '<span class="mask" title="Gizli değer maskelendi">••• $1</span>');
  return t.replace(/\u0000([^\u0001]*)\u0001/g, "<code>$1</code>");
}
function md(src) {
  const L = esc(src || "").split("\n"), out = [];
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^```/.test(l)) { const lang = l.slice(3).trim().replace(/[^\w+.-]/g, ""); const b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++; out.push("<pre" + (lang ? ' data-lang="' + lang + '"' : "") + "><code>" + b.join("\n") + "</code></pre>"); continue; }
    if (/^#{1,4}\s/.test(l)) { const n = l.match(/^#+/)[0].length; out.push("<h" + (n + 2) + ">" + inline(l.replace(/^#+\s*/, "")) + "</h" + (n + 2) + ">"); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < L.length && /^\s*\|[\s:|-]+\|\s*$/.test(L[i + 1])) {
      const row = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
      let h = '<div class="tw"><table><tr>' + row(l).map((c) => "<th>" + c + "</th>").join("") + "</tr>"; i += 2;
      while (i < L.length && /^\s*\|/.test(L[i])) h += "<tr>" + row(L[i++]).map((c) => "<td>" + c + "</td>").join("") + "</tr>";
      out.push(h + "</table></div>"); continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) { const ord = /^\s*\d+\./.test(l); const it = []; while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) it.push("<li>" + inline(L[i++].replace(/^\s*([-*]|\d+\.)\s+/, "")) + "</li>"); out.push((ord ? "<ol>" : "<ul>") + it.join("") + (ord ? "</ol>" : "</ul>")); continue; }
    if (/^&gt;\s?/.test(l)) { const q = []; while (i < L.length && /^&gt;\s?/.test(L[i])) q.push(inline(L[i++].replace(/^&gt;\s?/, ""))); out.push("<blockquote>" + q.join("<br>") + "</blockquote>"); continue; }
    if (!l.trim()) { i++; continue; }
    const p = []; while (i < L.length && L[i].trim() && !/^(```|#{1,4}\s|\s*([-*]|\d+\.)\s|&gt;)/.test(L[i])) p.push(inline(L[i++])); out.push("<p>" + p.join("<br>") + "</p>");
  }
  return out.join("");
}

// Panel üst menüsü
function panelNav(active) {
  const n = document.getElementById("pnav");
  if (!n) return;
  const items = [["/timeline/", "Zaman çizelgesi"], ["/panel/", "Sohbetler"], ["/panel/ayarlar.html", "Agentlar ve güvenlik"]];
  n.innerHTML = items.map(([h, t]) => '<a href="' + h + '"' + (h === active ? ' aria-current="page"' : "") + ">" + t + "</a>").join("") + '<button class="btn" type="button" id="cikis">Çıkış</button>';
  document.getElementById("cikis").addEventListener("click", logout);
}
