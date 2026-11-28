// Agentlar, tokenler, passkeyler ve kayıt.
"use strict";
if (requireLogin()) {
  panelNav("/panel/ayarlar.html");
  const err = (e) => { if (onAuthError(e)) return; const p = $("#hata"); p.hidden = false; p.textContent = passkeyMsg(e); };
  $("#mcpurl").textContent = API + "/mcp";
  $("#mcpcmd").textContent = "claude mcp add --transport http kariyer-arsivi " + API + "/mcp";
  const btn = (txt, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn " + (cls || ""); b.textContent = txt; b.addEventListener("click", fn); return b; };

  async function agents() {
    const { agents } = await api("/api/agents");
    const t = $("#agents");
    t.innerHTML = "<tr><th>Ad</th><th>Tür</th><th>Yetki</th><th>Son kullanım</th><th>Bilgisayar</th><th>Bitiş</th><th></th></tr>";
    if (!agents.length) t.insertAdjacentHTML("beforeend", '<tr><td colspan="7" class="empty">Henüz agent yok.</td></tr>');
    for (const a of agents) {
      const tr = document.createElement("tr");
      tr.innerHTML = "<td>" + esc(a.name) + "</td><td>" + (a.kind === "oauth" ? "MCP (OAuth)" : "API tokeni") + '</td><td class="mono">' + esc(a.scopes) + "</td><td>" + fsec(a.last_used_at) +
        '</td><td class="mono">' + esc(a.last_host || "—") + "</td><td>" + (a.expires_at ? fsec(a.expires_at).slice(0, -6) : "—") + "</td><td></td>";
      tr.lastChild.appendChild(btn("Geri al", "danger", async () => {
        if (!confirm(a.name + " için erişim geri alınsın mı? Tokenleri hemen geçersiz olur.")) return;
        try { await api("/api/agents?id=" + encodeURIComponent(a.id), { method: "DELETE" }); agents(); audit(); } catch (e) { err(e); }
      }));
      t.appendChild(tr);
    }
  }
  async function creds() {
    const { credentials } = await api("/api/credentials");
    const t = $("#creds");
    t.innerHTML = "<tr><th>Ad</th><th>Eklendi</th><th>Son giriş</th><th></th></tr>";
    for (const c of credentials) {
      const tr = document.createElement("tr");
      tr.innerHTML = "<td>" + esc(c.name) + "</td><td>" + fsec(c.created_at) + "</td><td>" + fsec(c.last_used_at) + "</td><td></td>";
      if (credentials.length > 1) tr.lastChild.appendChild(btn("Sil", "danger", async () => {
        if (!confirm(c.name + " silinsin mi? Bu passkey ile artık giriş yapılamaz.")) return;
        try { await api("/api/credentials?id=" + encodeURIComponent(c.id), { method: "DELETE" }); creds(); audit(); } catch (e) { err(e); }
      }));
      t.appendChild(tr);
    }
  }
  const ACT = { giris: "Giriş", cikis: "Çıkış", "giris-basarisiz": "Başarısız giriş", "kurulum-reddedildi": "Yanlış kurulum kodu", "passkey-eklendi": "Passkey eklendi", "passkey-silindi": "Passkey silindi",
    "agent-eklendi": "Token oluşturuldu", "agent-geri-alindi": "Erişim geri alındı", "agent-onaylandi": "MCP agentı onaylandı", "agent-reddedildi": "MCP agentı reddedildi", gonderim: "Gönderim" };
  async function audit() {
    const { audit: entries } = await api("/api/audit?limit=200");
    $("#audit").innerHTML = "<tr><th>Zaman</th><th>Kim</th><th>Ne</th><th>Ayrıntı</th><th>IP</th></tr>" + entries.map((e) =>
      "<tr><td>" + fsec(e.at) + "</td><td>" + esc(e.actor) + "</td><td>" + esc(ACT[e.action] || e.action.replace(/^mcp:/, "MCP · ")) + '</td><td class="mono">' + esc(e.detail || "") + '</td><td class="mono">' + esc(e.ip || "") + "</td></tr>").join("");
  }
  $("#anew").addEventListener("click", async () => {
    const name = $("#aname").value.trim();
    if (!name) return $("#aname").focus();
    try {
      const r = await api("/api/agents", { method: "POST", body: { name, scopes: $("#ascope").value.split(" "), days: +$("#adays").value } });
      $("#tokval").textContent = r.token; $("#newtok").hidden = false; $("#aname").value = "";
      agents(); audit();
    } catch (e) { err(e); }
  });
  $("#padd").addEventListener("click", async () => {
    try {
      const { challengeId, options } = await api("/api/auth/register/options", { method: "POST", body: {} });
      const response = await passkey.create(options);
      await api("/api/auth/register/verify", { method: "POST", body: { challengeId, response, name: $("#pname").value.trim() || "Passkey" } });
      $("#pname").value = ""; creds(); audit();
    } catch (e) { err(e); }
  });
  Promise.all([agents(), creds(), audit()]).catch(err);
}
