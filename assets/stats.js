// Reads Basilisk's anonymous counters and draws the stats page.
// The counter service allows about 30 reads per 10 seconds, so reads are paced.
(async () => {
  const NS = 'basilisknews', API = 'https://abacus.jasoncameron.dev';
  const S = JSON.parse(document.getElementById('stats-data').textContent);
  const $ = (s) => document.querySelector(s);
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null ? '0' : n.toLocaleString('en-CA'));
  try { localStorage.setItem('bsk-notrack', '1'); } catch {} // the owner's own visits never count

  let last = 0;
  const get = async (k) => {
    const wait = Math.max(0, last + 380 - Date.now()); last = Date.now() + wait;
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try { const r = await fetch(`${API}/get/${NS}/${k.toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, 60)}`); return r.ok ? (await r.json()).value ?? 0 : 0; } catch { return null; }
  };
  const set = (sel, v) => { const el = $(sel); if (el) el.textContent = fmt(v); };

  // 1. headline numbers and the last 14 days
  const days = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (13 - i)); return d.toLocaleDateString('en-CA'); });
  const total = await get('v-total'); set('#t-total', total);
  const perDay = [];
  for (const d of days) perDay.push((await get(`d-${d}`)) || 0);
  set('#t-today', perDay[13]); set('#t-week', perDay.slice(7).reduce((a, b) => a + b, 0));
  const max = Math.max(1, ...perDay);
  $('#days').innerHTML = perDay.map((v, i) => `<div class="sbar" title="${days[i]}: ${v} views"><span class="sval">${v || ''}</span><i style="height:${(v / max) * 100}%"></i><span class="slab">${new Date(days[i] + 'T12:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</span></div>`).join('');

  // 2. Serpentine ads
  let adClicks = 0;
  const rows = [];
  for (const a of S.ads) {
    const clicks = (await get(`c-ad-${a.article}`)) || 0;
    const views = (await get(`p-sponsored-${a.article}`)) || 0;
    const cta = (await get(`c-cta-${a.article}`)) || 0;
    adClicks += clicks;
    rows.push(`<tr><td>${esc(a.headline)}</td><td>${fmt(clicks)}</td><td>${fmt(views)}</td><td>${fmt(cta)}</td></tr>`);
  }
  $('#ads').innerHTML = rows.join('');
  set('#t-adclicks', adClicks);
  $('#t-ctr').textContent = total ? `${((adClicks / total) * 100).toFixed(1)}%` : '0%';

  // 3. engagement
  for (const [k, sel] of [['c-briefing', '#e-brief'], ['c-story-open', '#e-open'], ['c-source', '#e-source'], ['c-share', '#e-share'], ['c-react', '#e-react']]) set(sel, await get(k));

  // 4. every page, filled in as the counts arrive, then sorted
  const list = [];
  const tbody = $('#pages');
  for (const p of S.pages) {
    const v = (await get(p.key)) || 0;
    list.push({ ...p, v });
    list.sort((a, b) => b.v - a.v);
    tbody.innerHTML = list.filter((x) => x.v > 0).slice(0, 25).map((x) => `<tr><td><a href="${x.href}">${esc(x.title)}</a></td><td class="muted">${esc(x.kind)}</td><td>${fmt(x.v)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No page views yet.</td></tr>';
    $('#pages-status').textContent = `Checked ${list.length} of ${S.pages.length} pages`;
  }
  $('#pages-status').textContent = `All ${S.pages.length} pages checked`;
  $('#updated').textContent = `Updated ${new Date().toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}`;
})();
