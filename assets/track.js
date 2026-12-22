// Serpentine News stats: anonymous counts only (no cookies, no personal data, nothing that identifies a reader).
// Counts live at abacus.jasoncameron.dev under the namespace below; lib/insights.js and stats.html read them.
// What is counted, all as plain totals:
//   views, visits (sessions), where visits come from, device type, hour and weekday of the visit,
//   new or returning, how far a story is read and for how long, which feed cards are seen and clicked
//   (and at what position), clicks on ads, sources, shares, reactions and follow buttons.
// Each reader's topic interests stay in their own browser (localStorage) and only reorder their own feed.
(() => {
  const NS = 'basilisknews';
  const API = 'https://abacus.jasoncameron.dev';
  let off = false;
  try {
    if (/[?&]nostats\b/.test(location.search)) localStorage.setItem('bsk-notrack', '1');
    off = localStorage.getItem('bsk-notrack') === '1' || navigator.webdriver || location.hostname === 'localhost'
      // search engines and link-preview robots run the page too; they are not readers (added Dec 15)
      || /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|bingpreview|google-inspectiontool|chrome-lighthouse/i.test(navigator.userAgent);
  } catch {}
  const key = (k) => k.toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, 60);
  // The counter service takes about 30 hits per 10 seconds from one reader and refuses the rest. Firing every hit at once
  // (the feed alone sends 4 per card seen) went over that, and page views and visits got lost. So hits go through a queue:
  // views, visits and sources first, everything paced under the limit (shared across pages of the visit), refused hits retried.
  const CORE = /^(v-total|d-|s-|u-|h-|hs-|sess|p-|src-|in-)/;
  // Views, visits and sources must never be lost, or the numbers stop adding up (a visit with no page view). So each of
  // them waits in a small outbox in this browser until the counter has taken it: if the reader leaves before it was
  // sent, or it was refused or the network failed, the next page this browser opens sends it (Dec 18).
  // A hit already on its way is not in the outbox, so nothing is counted twice.
  const OUT = 'bsk-out';
  const box = { read: () => { try { return JSON.parse(localStorage.getItem(OUT) || '[]'); } catch { return []; } },
    write: (a) => { try { localStorage.setItem(OUT, JSON.stringify(a.slice(-80))); } catch {} } };
  // one id per browser tab (kept across its pages): the previous page in this tab is gone, so whatever it left is ours
  const tab = (() => { try { let t = sessionStorage.getItem('bsk-tab'); if (!t) { t = Math.random().toString(36).slice(2, 8); sessionStorage.setItem('bsk-tab', t); } return t; } catch { return Math.random().toString(36).slice(2, 8); } })();
  const hi = [], lo = [];
  let timer = 0;
  const save = () => { const mine = hi.map(([k, , id]) => ({ k, id, tab, t: Date.now() })); box.write([...box.read().filter((x) => x.tab !== tab), ...mine]); };
  const budget = () => { try { return JSON.parse(sessionStorage.getItem('bsk-sent') || '[]').filter((t) => Date.now() - t < 10000); } catch { return []; } };
  const spend = (b) => { b.push(Date.now()); try { sessionStorage.setItem('bsk-sent', JSON.stringify(b)); } catch {} };
  const later = (ms) => { if (!timer) timer = setTimeout(pump, ms); };
  const pump = () => {
    timer = 0;
    while (hi.length || lo.length) {
      const b = budget();
      if (b.length >= 26) { save(); later(10050 - (Date.now() - b[0])); return; }
      const core = !!hi.length, item = (core ? hi : lo).shift(), [k, tries] = item;
      spend(b);
      const again = () => { if (core || tries < 2) { (core ? hi : lo).push([k, tries + 1, item[2]]); if (core) save(); later(Math.min(30000, 2000 * 2 ** tries)); } };
      fetch(`${API}/hit/${NS}/${key(k)}`, { keepalive: true, mode: 'cors' })
        .then((r) => { if (r.status === 429 || r.status >= 500) again(); })
        .catch(again);
    }
    save();
  };
  const hit = (k) => {
    if (off) return;
    if (CORE.test(k)) { hi.push([k, 0, Math.random().toString(36).slice(2, 10)]); save(); } else lo.push([k, 0]);
    later(0);
  };
  // hits left behind by the previous page in this tab, or by another tab gone quiet for a minute, go first
  if (!off) {
    const left = box.read(), stale = left.filter((x) => x.tab === tab || Date.now() - x.t > 60000);
    if (stale.length) { box.write(left.filter((x) => !stale.includes(x))); for (const x of stale) hi.push([x.k, 0, x.id]); save(); later(0); }
  }
  window.BSK_HIT = hit;
  const sid = (id = '') => id.replace(/[^a-z0-9]/gi, '').slice(-6).toLowerCase();
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };

  // ---------- reader's own interests (stays on this device) ----------
  const taste = (topic, amount) => {
    if (!topic) return;
    try {
      const t = JSON.parse(localStorage.getItem('bsk-taste') || '{}');
      for (const k of Object.keys(t)) t[k] *= 0.98; // older interests fade slowly
      t[topic] = (t[topic] || 0) + amount;
      localStorage.setItem('bsk-taste', JSON.stringify(t));
    } catch {}
  };

  // ---------- page view: total, per day, per page ----------
  const now = new Date();
  const day = now.toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }); // YYYY-MM-DD, Toronto time, so every reader's visit lands on the same day as the stats page shows (was the reader's own time zone until Dec 14)
  const rel = location.pathname.replace(/^.*?\/(news|blog|sponsored|topic)\//, '$1/').replace(/\.html$/, '');
  const page = /^(news|blog|sponsored|topic)\//.test(rel) ? rel.replace('/', '-') : 'home';
  const isStory = page.startsWith('news-') || page.startsWith('blog-');
  const topic = typeof window.WS_CTX === 'string' && /^[A-Z]/.test(window.WS_CTX) ? window.WS_CTX : '';
  hit('v-total'); hit(`d-${day}`);
  // different readers per day: each browser counts once a day (from Dec 15). A visit counts again whenever a reader comes
  // back in a new tab or a new in-app browser (YouTube, Instagram), so visits run higher than readers.
  try { if (localStorage.getItem('bsk-day') !== day) { localStorage.setItem('bsk-day', day); hit(`u-${day}`); } } catch {}
  if (page !== 'home' || /\/(index\.html)?$/.test(location.pathname)) hit(`p-${page}`);

  // ---------- the visit: once per session ----------
  const r = new URLSearchParams(location.search).get('r');
  const ref = /^[a-z]{2}[a-z0-9]{1,8}$/.test(r || '') ? r : '';
  if (ref) { hit(`in-${ref}`); hit(`in-${ref.slice(0, 2)}`); try { history.replaceState(null, '', location.pathname + location.hash); } catch {} }
  const pages = +(ss.get('bsk-pages') || 0) + 1;
  ss.set('bsk-pages', String(pages));
  if (pages === 1) {
    hit('sess'); hit(`s-${day}`); // visits per day, for the 1,500 a day goal
    const fromCode = { bs: 'bluesky', md: 'mastodon', fb: 'facebook', ig: 'instagram', gr: 'groups', rd: 'reddit', ad: 'ads', nl: 'email', sh: 'shares', yt: 'youtube' }[ref.slice(0, 2)];
    let host = ''; try { host = document.referrer ? new URL(document.referrer).hostname : ''; } catch {}
    const src = fromCode || (!host ? 'direct'
      : /facebook\.|fb\.(com|me)/.test(host) ? 'facebook' : /instagram\./.test(host) ? 'instagram' : /bsky\./.test(host) ? 'bluesky'
      : /mastodon|mstdn|mas\.to|fosstodon|hachyderm/.test(host) ? 'mastodon' : /google\./.test(host) ? 'google' : /bing\./.test(host) ? 'bing'
      : /duckduckgo\./.test(host) ? 'duckduckgo' : /(^|\.)(t\.co|x\.com|twitter\.com)$/.test(host) ? 'x' : /reddit\./.test(host) ? 'reddit'
      : /linkedin\./.test(host) ? 'linkedin' : /youtube\.|youtu\.be/.test(host) ? 'youtube' : host === location.hostname ? 'direct' : 'other');
    hit(`src-${src}`); ss.set('bsk-src', src);
    hit(`dev-${matchMedia('(max-width: 760px), (pointer: coarse)').matches ? 'mobile' : 'desktop'}`);
    hit(`hr-${String(now.getHours()).padStart(2, '0')}`); hit(`wd-${now.getDay()}`);
    try { const seen = localStorage.getItem('bsk-first'); hit(seen ? 'vis-back' : 'vis-new'); if (!seen) localStorage.setItem('bsk-first', day); } catch {}
  } else if (pages === 2) hit('s-2plus'); // a visit that went past its first page

  // ---------- real readers (Dec 22) ----------
  // Robots that open the links in our posts run this page too, so views, visits and "different readers" include them.
  // A real reader is a browser that had the page on screen for 5 seconds AND moved, touched, scrolled or typed.
  // Counted once a day per browser, in total and by where the visit came from. Scroll events alone don't count: pages
  // and robots can scroll by themselves.
  try {
    if (!off && localStorage.getItem('bsk-real') !== day) {
      const ACTS = ['pointermove', 'pointerdown', 'touchmove', 'wheel', 'keydown'];
      let secs = 0, acted = false, counted = false;
      const check = () => {
        if (counted || !acted || secs < 5) return;
        counted = true; clearInterval(tick); ACTS.forEach((n) => removeEventListener(n, act));
        if (localStorage.getItem('bsk-real') === day) return; // another tab already counted this browser today
        localStorage.setItem('bsk-real', day); hit(`h-${day}`); hit(`hs-${ss.get('bsk-src') || 'other'}`);
      };
      const act = (e) => { if (e.isTrusted) { acted = true; check(); } };
      const tick = setInterval(() => { if (document.visibilityState === 'visible') { secs++; check(); } }, 1000);
      ACTS.forEach((n) => addEventListener(n, act, { passive: true }));
    }
  } catch {}

  // ---------- reading a story page: how far and how long ----------
  if (isStory) {
    hit(`trd-${topic || 'other'}`); taste(topic, 1);
    const marks = new Set();
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      const f = h > 0 ? (scrollY / h) * 100 : 100;
      for (const m of [25, 50, 75, 100]) if (f >= m - 3 && !marks.has(m)) { marks.add(m); hit(`rd-${m}`); }
    };
    addEventListener('scroll', onScroll, { passive: true }); setTimeout(onScroll, 1500);
    // time with the page actually on screen
    let shown = 0, since = document.visibilityState === 'visible' ? Date.now() : 0, sent = false;
    const tally = () => { if (since) { shown += Date.now() - since; since = 0; } };
    const send = () => {
      if (sent) return; tally(); sent = true;
      const s = shown / 1000;
      hit(`dw-${s < 10 ? '0-10' : s < 30 ? '10-30' : s < 60 ? '30-60' : s < 120 ? '60-120' : '120+'}`);
      if (s >= 30) { hit(`eng-${topic || 'other'}`); taste(topic, 2); }
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(); else if (!sent) since = Date.now(); });
    addEventListener('pagehide', send);
  }

  // ---------- home feed: which cards are seen, which get clicked, at what position ----------
  const posBucket = (i) => (i < 3 ? String(i + 1) : i < 6 ? '4-6' : i < 9 ? '7-9' : '10+');
  const feedArm = () => document.documentElement.dataset.feed || 'ranked';
  const seenCards = new Set();
  const timers = new Map();
  const io = 'IntersectionObserver' in window && new IntersectionObserver((es) => es.forEach((e) => {
    const el = e.target, id = el.dataset.id;
    if (e.isIntersecting && e.intersectionRatio >= 0.5) {
      // counted as seen after a full second at least half on screen
      if (!timers.has(el)) timers.set(el, setTimeout(() => {
        if (seenCards.has(id)) return; seenCards.add(id); io.unobserve(el);
        hit(`fi-${sid(id)}`); hit(`fpi-${posBucket(+el.dataset.pos || 0)}`); hit(`fx-${feedArm()}-i`);
        if (el.dataset.cat) { hit(`fti-${el.dataset.cat}`); taste(el.dataset.cat, -0.05); }
      }, 1000));
    } else { clearTimeout(timers.get(el)); timers.delete(el); }
  }), { threshold: [0, 0.5] });
  const watchFeed = () => { if (io) document.querySelectorAll('.card[data-id], .lead[data-id]').forEach((el) => { if (!seenCards.has(el.dataset.id)) io.observe(el); }); };
  addEventListener('ws:render', watchFeed); setTimeout(watchFeed, 500);

  // ---------- clicks ----------
  document.addEventListener('click', (e) => {
    const t = e.target;
    const card = t.closest('.card[data-id], .lead[data-id]');
    if (card && !t.closest('[data-save]')) {
      hit(`fc-${sid(card.dataset.id)}`); hit(`fpc-${posBucket(+card.dataset.pos || 0)}`); hit(`fx-${feedArm()}-c`);
      if (card.dataset.cat) hit(`ftc-${card.dataset.cat}`); // the read itself adds to the reader's interests
      return;
    }
    if (t.closest('[data-save]')) { const p = window.WS_DATA?.posts.find((x) => x.id === t.closest('[data-save]').dataset.save); if (p) taste(p.category, 2); }
    if (t.closest('[data-next], .next-read, .fy-card')) hit('nx');
    const ad = t.closest('.ad-unit');
    if (ad) { const m = ad.getAttribute('href').match(/sponsored\/([\w-]+)\.html/); hit(`c-ad-${ad.dataset.adArticle || (m ? m[1] : 'other')}`); if (ad.dataset.adId) hit(`a-clk-${ad.dataset.adId}`); return; }
    const cta = t.closest('.sp-cta');
    if (cta) { hit(`c-cta-${page.replace('sponsored-', '')}`); return; }
    const fol = t.closest('[data-follow]');
    if (fol) { hit(`c-follow-${fol.dataset.follow}`); hit('c-follow'); return; }
    if (t.closest('[data-briefing]')) { hit('c-briefing'); return; }
    const sl = t.closest('[data-sharelink]'); if (sl) { hit('c-share'); hit(`c-share-${sl.dataset.sharelink}`); return; }
    if (t.closest('[data-share]')) { hit('c-share'); return; }
    if (t.closest('[data-react]')) { hit('c-react'); return; }
    const a = t.closest('a[target="_blank"]');
    if (a && !a.relList.contains('sponsored')) hit('c-source');
  }, true);

  // stories opened in the slide-in reader count as views of that story
  addEventListener('ws:read', (e) => {
    const p = window.WS_DATA?.posts.find((x) => x.id === e.detail.id);
    if (p) { hit('v-total'); hit(`d-${day}`); hit(`p-news-${p.slug}`); // a story read in the slide-in counts as a page view of the day too (Dec 18)
      hit('c-story-open'); hit(`trd-${p.category}`); taste(p.category, 1); if (+ss.get('bsk-pages') === 1) { ss.set('bsk-pages', '2'); hit('s-2plus'); } }
  });
})();
