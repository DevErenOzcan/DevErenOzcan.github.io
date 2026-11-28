// Gizli giriş ekranı: ilk passkey kurulumu, passkey ile giriş ve MCP agentları için OAuth onayı.
"use strict";
const box = document.getElementById("kutu");
const q = new URLSearchParams(location.search);
const onay = q.get("onay");
const show = (html) => { box.innerHTML = html; };
const fail = (e) => { const p = $("#hata") || box.appendChild(Object.assign(document.createElement("p"), { id: "hata", className: "err" })); p.textContent = e; };
const busy = (b, on) => { b.disabled = on; };

async function start() {
  if (!passkey.supported()) return show('<h1>Giriş</h1><p class="err">Bu tarayıcı passkey desteklemiyor.</p>');
  let st;
  try { st = await api("/api/auth/status", { auth: false }); } catch (e) { return show('<h1>Giriş</h1><p class="err">' + esc(e.message) + "</p>"); }
  if (!st.registered) return setup();
  if (onay) return approveStep();
  if (session.get()) return location.replace(safeBack(q.get("geri")));
  loginStep();
}

function setup() {
  show('<h1>İlk kurulum</h1><p class="note">Henüz passkey yok. Worker\'a <code>SETUP_CODE</code> olarak verdiğin kurulum kodunu yaz; bu cihazın passkey\'i kaydedilecek.</p>' +
    '<label class="field">Kurulum kodu<input class="txt" id="kod" type="password" autocomplete="off" required></label>' +
    '<label class="field">Passkey adı<input class="txt" id="ad" type="text" maxlength="60" value="Bu cihaz"></label>' +
    '<div class="row"><button class="btn primary" id="kaydet" type="button">Passkey oluştur</button></div>');
  const b = $("#kaydet");
  b.addEventListener("click", async () => {
    busy(b, true);
    try {
      const setupCode = $("#kod").value;
      const { challengeId, options } = await api("/api/auth/register/options", { method: "POST", body: { setupCode }, auth: false });
      const response = await passkey.create(options);
      const s = await api("/api/auth/register/verify", { method: "POST", body: { challengeId, response, setupCode, name: $("#ad").value }, auth: false });
      session.set(s);
      location.replace(onay ? location.href : "/panel/ayarlar.html");
    } catch (e) { fail(passkeyMsg(e)); busy(b, false); }
  });
}

function loginStep(text) {
  show("<h1>Giriş</h1>" + (text || '<p class="note">Bu alan yalnız site sahibi içindir.</p>') +
    '<div class="row"><button class="btn primary" id="gir" type="button">Passkey ile giriş</button></div>');
  const b = $("#gir");
  b.addEventListener("click", async () => {
    busy(b, true);
    try {
      await login();
      if (onay) return approveStep();
      location.replace(safeBack(q.get("geri")));
    } catch (e) { fail(e.status === 401 ? "Giriş başarısız." : passkeyMsg(e)); busy(b, false); }
  });
}

// OAuth onayı: oturum en çok 10 dakikalık olmalı (sunucu da denetler), değilse passkey yeniden istenir.
async function approveStep() {
  const s = session.get();
  if (!s || !s.at || s.at < Date.now() / 1000 - 540) {
    return loginStep('<p class="note">Bir agent arşive okuma erişimi istiyor. Onaylamak için passkey ile giriş yap.</p>');
  }
  let r;
  try { r = await api("/api/oauth/request?id=" + encodeURIComponent(onay)); } catch (e) {
    if (e.status === 401) return loginStep('<p class="note">Oturum doldu, yeniden giriş yap.</p>');
    return show('<h1>Agent onayı</h1><p class="err">' + esc(e.message) + '</p><p><a href="/panel/">Panele git</a></p>');
  }
  show('<h1>Agent onayı</h1><p><b>' + esc(r.client_name) + "</b> sohbet arşivini <b>okumak</b> istiyor.</p>" +
    '<p class="note">İzin verirsen bu adrese yönlendirileceksin: <span class="mono">' + esc(r.redirect_host) + "</span>. " +
    "Bu adresi tanımıyorsan reddet. Erişimi sonra Agentlar sayfasından geri alabilirsin.</p>" +
    '<p class="note">Yetki: ' + r.scopes.map(esc).join(", ") + " (yazamaz, silemez)</p>" +
    '<div class="row"><button class="btn primary" id="evet" type="button">İzin ver</button><button class="btn" id="hayir" type="button">Reddet</button></div>');
  const go = async (approve, b) => {
    busy($("#evet"), true); busy($("#hayir"), true);
    try {
      const d = await api("/api/oauth/approve", { method: "POST", body: { id: onay, approve } });
      show("<h1>Agent onayı</h1><p class=\"" + (approve ? "ok" : "note") + "\">" + (approve ? "İzin verildi." : "Reddedildi.") + " Uygulamaya dönülüyor…</p>");
      location.href = d.redirect;
    } catch (e) {
      if (e.status === 401) return loginStep('<p class="note">Onay için passkey ile yeniden giriş gerekli.</p>');
      fail(e.message); busy($("#evet"), false); busy($("#hayir"), false);
    }
  };
  $("#evet").addEventListener("click", () => go(true));
  $("#hayir").addEventListener("click", () => go(false));
}

start();
