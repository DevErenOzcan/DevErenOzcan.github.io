// Tek sohbet: /panel/sohbet.html#<klasör>/<YYYY-MM-DD_HH-MM-SS>/m<n>
"use strict";
if (requireLogin()) {
  panelNav("");
  const ROLE = { user: "Sen", assistant: "Yapay zekâ", note: "Not" };
  let cur = null, F = null;
  const parseHash = () => { const h = decodeURIComponent(location.hash.slice(1)); const m = h.match(/^(.*?)(?:\/(m\d+))?$/); return { id: m[1], mid: m[2] || null }; };
  const FL = (f) => (F && F[f]) || f;
  async function load() {
    const { id, mid } = parseHash(), box = $("#msgs");
    if (!id) { box.innerHTML = '<p class="empty">Bir sohbet seçilmedi. <a href="/panel/">Sohbetler</a></p>'; return; }
    if (!cur || cur.id !== id) {
      box.innerHTML = '<p class="empty">Yükleniyor…</p>';
      try {
        const [c, idx] = await Promise.all([api("/api/chat?id=" + encodeURIComponent(id)), F ? null : api("/api/index").catch(() => null)]);
        if (idx) F = idx.folders || {};
        cur = c;
      } catch (e) {
        if (onAuthError(e)) return;
        box.innerHTML = '<p class="empty">' + (e.status === 404 ? "Sohbet bulunamadı: " + esc(id) : esc(e.message)) + "</p>"; return;
      }
      render();
    }
    focus(mid);
  }
  const link = (id) => "#" + id.split("/").map(encodeURIComponent).join("/");
  function render() {
    const c = cur;
    document.title = c.title + " · Arşiv";
    $("#title").textContent = c.title;
    const same = c.start.slice(0, 10) === (c.end || c.start).slice(0, 10);
    $("#meta").textContent = (SRC[c.source] || c.source) + " · " + fdt(c.start) + " – " + (same ? ftime(c.end || c.start) : fdt(c.end));
    $("#chips").innerHTML = '<a class="chip main" href="/panel/#' + esc(c.folder) + '">' + esc(FL(c.folder)) + "</a>" + (c.secondary || []).map((s) => '<a class="chip" href="/panel/#' + esc(s) + '">yan konu: ' + esc(FL(s)) + "</a>").join("");
    $("#ozet").textContent = c.summary || "";
    $("#cont").innerHTML = c.continues ? '<a class="contlink" href="' + link(c.continues) + '">↰ Bu oturum önceki bir oturumun devamı. Önceki kısma git</a>' : "";
    const k = c.counts || {};
    $("#counts").textContent = (k.user || 0) + " mesajın · " + (k.assistant || 0) + " cevap · " + (k.tool || 0) + " araç adımı";
    const box = $("#msgs");
    box.innerHTML = "";
    let grp = null;
    for (const m of c.messages) {
      if (m.role === "tool") {
        if (!grp) { grp = document.createElement("details"); grp.className = "toolgrp"; grp.innerHTML = "<summary></summary>"; grp._n = 0; box.appendChild(grp); }
        grp._n++; grp.querySelector("summary").textContent = grp._n + " araç adımı";
        const t = m.tool || {}, d = document.createElement("div");
        d.className = "msg tool" + (t.error ? " err" : ""); d.id = "m" + m.n;
        d.innerHTML = '<div class="h"><span>' + esc(t.name) + (t.error ? " · hata" : "") + "</span><span>" + ftime(m.time) + '</span><a href="' + link(c.id) + "/m" + m.n + '">m' + m.n + '</a></div><div class="tin">' + esc(t.input || "") + "</div>" + (t.output ? '<pre class="tout">' + esc(t.output) + "</pre>" : "");
        grp.appendChild(d); continue;
      }
      grp = null;
      const d = document.createElement("article");
      d.className = "msg " + (ROLE[m.role] ? m.role : "note"); d.id = "m" + m.n;
      d.innerHTML = '<div class="h"><span class="who">' + (ROLE[m.role] || esc(m.role)) + "</span><span>" + ftime(m.time) + '</span><a href="' + link(c.id) + "/m" + m.n + '" title="Bu mesajın adresi">m' + m.n + '</a></div><div class="body">' + md(m.text) + "</div>";
      box.appendChild(d);
    }
    applyTools();
  }
  function applyTools() { const on = $("#showtools").checked; document.querySelectorAll(".toolgrp").forEach((g) => (g.open = on)); }
  function focus(mid) {
    document.querySelectorAll(".msg.hit").forEach((e) => e.classList.remove("hit"));
    if (!mid) { window.scrollTo(0, 0); return; }
    const t = document.getElementById(mid);
    if (!t) return;
    const g = t.closest("details"); if (g) g.open = true;
    t.classList.add("hit"); t.scrollIntoView({ block: "center" });
  }
  $("#showtools").addEventListener("change", applyTools);
  window.addEventListener("hashchange", load);
  load();
}
