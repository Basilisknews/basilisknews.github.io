// Basilisk stats: anonymous counts only (no cookies, no personal data).
// Counts live at abacus.jasoncameron.dev under the namespace below; stats.html reads them.
(() => {
  const NS = 'basilisknews';
  const API = 'https://abacus.jasoncameron.dev';
  let off = false;
  try {
    if (/[?&]nostats\b/.test(location.search)) localStorage.setItem('bsk-notrack', '1');
    off = localStorage.getItem('bsk-notrack') === '1' || navigator.webdriver || location.hostname === 'localhost';
  } catch {}
  const key = (k) => k.toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, 60);
  const hit = (k) => { if (!off) fetch(`${API}/hit/${NS}/${key(k)}`, { keepalive: true, mode: 'cors' }).catch(() => {}); };
  window.BSK_HIT = hit;

  // page view: total, per day, per page
  const day = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in the reader's time zone
  const rel = location.pathname.replace(/^.*?\/(news|blog|sponsored|topic)\//, '$1/').replace(/\.html$/, '');
  const page = /^(news|blog|sponsored|topic)\//.test(rel) ? rel.replace('/', '-') : 'home';
  hit('v-total'); hit(`d-${day}`);
  // visit from a social post: links carry ?r=<platform><story>, so the post lab knows which version brought people in
  try {
    const r = new URLSearchParams(location.search).get('r');
    if (r && /^[a-z]{2}[a-z0-9]{1,8}$/.test(r)) { hit(`in-${r}`); hit(`in-${r.slice(0, 2)}`); history.replaceState(null, '', location.pathname + location.hash); }
  } catch {}
  if (page !== 'home' || /\/(index\.html)?$/.test(location.pathname)) hit(`p-${page}`);

  // clicks
  document.addEventListener('click', (e) => {
    const t = e.target;
    const ad = t.closest('.ad-unit');
    if (ad) { const m = ad.getAttribute('href').match(/sponsored\/([\w-]+)\.html/); hit(`c-ad-${m ? m[1] : 'other'}`); if (ad.dataset.adId) hit(`a-clk-${ad.dataset.adId}`); return; }
    const cta = t.closest('.sp-cta');
    if (cta) { hit(`c-cta-${page.replace('sponsored-', '')}`); return; }
    const fol = t.closest('[data-follow]');
    if (fol) { hit(`c-follow-${fol.dataset.follow}`); hit('c-follow'); return; }
    if (t.closest('[data-briefing]')) { hit('c-briefing'); return; }
    if (t.closest('[data-share]')) { hit('c-share'); return; }
    if (t.closest('[data-react]')) { hit('c-react'); return; }
    const a = t.closest('a[target="_blank"]');
    if (a && !a.relList.contains('sponsored')) hit('c-source');
  }, true);

  // stories opened in the slide-in reader count as views of that story
  addEventListener('ws:read', (e) => {
    const p = window.WS_DATA?.posts.find((x) => x.id === e.detail.id);
    if (p) { hit(`p-news-${p.slug}`); hit('c-story-open'); }
  });
})();
