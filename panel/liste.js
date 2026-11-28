// Bütün sohbetler (konu klasörlerine göre) ve sunucuda tam metin arama.
"use strict";
if (requireLogin()) {
  panelNav("/panel/");
  const st = { q: "", src: new Set(Object.keys(SRC)), I: [], F: {} };
  const href = (id, n) => "/panel/sohbet.html#" + id.split("/").map(encodeURIComponent).join("/") + (n ? "/m" + n : "");
  const FL = (f) => st.F[f] || f;
  function draw() {
    const q = st.q.toLocaleLowerCase("tr");
    const rows = st.I.filter((r) => st.src.has(r.source) && (!q || r.title.toLocaleLowerCase("tr").includes(q) || FL(r.folder).toLocaleLowerCase("tr").includes(q)));
    $("#sum").textContent = rows.length + " / " + st.I.length + " sohbet";
    const by = {};
    rows.forEach((r) => (by[r.folder] = by[r.folder] || []).push(r));
    const folders = Object.keys(by).sort((a, b) => (a === "diger" ? 1 : b === "diger" ? -1 : by[b].length - by[a].length));
    $("#list").innerHTML = folders.map((f) => '<section class="fold" id="' + esc(f) + '"><h2>' + esc(FL(f)) + ' <span class="muted">' + by[f].length + '</span></h2><ul class="clist">' +
      by[f].sort((a, b) => b.start.localeCompare(a.start)).map((r) => '<li><a href="' + href(r.id) + '"><span class="d">' + fdt(r.start) + '</span><span class="t">' + esc(r.title) +
        (r.continues ? ' <span class="muted">(devam)</span>' : "") + '</span><span class="s">' + esc(SRC[r.source] || r.source) + '</span><span class="n">' + (r.counts ? r.counts.total : "") + " mesaj</span></a></li>").join("") +
      "</ul></section>").join("") || '<p class="empty">Eşleşen sohbet yok.</p>';
    if (location.hash) { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) t.scrollIntoView(); }
  }
  // Sunucudan gelen özetteki « » işaretleri dışında her şey kaçışlanır.
  const snip = (s) => esc(s).replace(/«/g, "<mark>").replace(/»/g, "</mark>");
  async function search(text) {
    const box = $("#sonuc");
    if (!text.trim()) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<p class="empty">Aranıyor…</p>';
    try {
      const src = st.src.size === Object.keys(SRC).length ? "" : [...st.src].length === 1 ? "&source=" + encodeURIComponent([...st.src][0]) : "";
      const { results } = await api("/api/search?limit=50&q=" + encodeURIComponent(text) + src);
      box.innerHTML = '<h2>“' + esc(text) + '” için ' + results.length + " sonuç</h2>" + (results.length ? '<ul class="hits">' + results.map((r) =>
        '<li><a href="' + href(r.id) + '"><span class="mono muted">' + fdt(r.start) + " · " + esc(FL(r.folder)) + " · " + esc(SRC[r.source] || r.source) + "</span><b>" + esc(r.title) + "</b>" +
        (r.snippet ? '<span class="snip">' + snip(r.snippet) + "</span>" : r.summary ? '<span class="snip">' + esc(r.summary) + "</span>" : "") + "</a></li>").join("") + "</ul>" : '<p class="empty">Sonuç yok.</p>');
    } catch (e) { if (!onAuthError(e)) box.innerHTML = '<p class="err">' + esc(e.message) + "</p>"; }
  }
  $("#srcs").innerHTML = Object.entries(SRC).map(([k, v]) => '<button class="btn" type="button" aria-pressed="true" data-k="' + k + '">' + v + "</button>").join("");
  $("#srcs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const k = b.dataset.k; st.src.has(k) ? st.src.delete(k) : st.src.add(k); b.setAttribute("aria-pressed", st.src.has(k)); draw(); });
  $("#q").addEventListener("input", (e) => { st.q = e.target.value; draw(); });
  $("#ara").addEventListener("keydown", (e) => { if (e.key === "Enter") search(e.target.value); });
  $("#ara").addEventListener("search", (e) => { if (!e.target.value) search(""); });
  api("/api/index").then((d) => { st.I = d.chats; st.F = d.folders || {}; draw(); }).catch((e) => { if (!onAuthError(e)) $("#list").innerHTML = '<p class="err">' + esc(e.message) + "</p>"; });
}
