// Serpentine News promo slots. Creatives, logo, images and video come from site.config.json "ads" (window.COIL_ADS).
// Slots: [data-ad="banner"], [data-ad="rect"], an in-feed card in the news grid,
// and a full-screen video slide inside the briefing deck (engage.js calls window.COIL_AD_HTML).
(() => {
  const A = window.COIL_ADS;
  if (!A || !A.creatives?.length) return;
  const R = window.WS_ROOT || '';
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Pick ads that fit this page's topic, never the same one twice on a page, weighted toward
  // the ones people click most (weights are worked out daily by build.js from the counts).
  const ctx = window.WS_CTX || 'home';
  // A page about the U.S. shows U.S. ads, a Canadian page shows Canadian ones; home and world pages show both.
  const region = window.WS_REGION || '';
  const inRegion = (c) => !region || region === 'Global' || !c.region || c.region.includes(region);
  const fits = A.creatives.filter((c) => inRegion(c) && (c.context || ['any']).some((x) => x === 'any' || x === ctx));
  const pool = fits.length ? fits : A.creatives.filter(inRegion).length ? A.creatives.filter(inRegion) : A.creatives, used = new Set();
  const w = (c) => (A.weights?.[c.id] ?? 1) * ((c.context || []).includes(ctx) ? 1.6 : 1); // topic match gets a boost
  const next = () => {
    let left = pool.filter((c) => !used.has(c.id)); if (!left.length) { used.clear(); left = pool; }
    let r = Math.random() * left.reduce((a, c) => a + w(c), 0);
    const c = left.find((x) => (r -= w(x)) <= 0) || left[0];
    used.add(c.id);
    const hit = (k) => (window.BSK_HIT ? window.BSK_HIT(k) : setTimeout(() => window.BSK_HIT?.(k), 800));
    hit(`a-imp-${c.id}`); hit('a-imp');
    return c;
  };
  const label = `<span class="ad-label">From Serpentine</span>`;
  const logo = A.logo ? `<img class="ad-logo on-dark" src="${R}${A.logo}" alt="${esc(A.advertiser)}"><img class="ad-logo on-light" src="${R}${A.logo.replace('.svg', '-dark.svg')}" alt="${esc(A.advertiser)}">` : `<strong>${esc(A.advertiser)}</strong>`;

  // every ad goes straight to serpentine.ca (his call, 2026-12-09), tagged so Serpentine can see the visits came from the news site
  const href = (c) => `${A.url}?utm_source=serpentine-news&utm_medium=display&utm_campaign=${encodeURIComponent(c.id || 'ad')}`;
  const unit = (kind, c = next()) => `<a class="ad-unit ad-${kind}" data-ad-id="${esc(c.id || '')}" data-ad-article="${esc(c.article || 'other')}" href="${esc(href(c))}" target="_blank" rel="noopener">
<svg class="ad-lines" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70 C 80 40, 160 100, 240 70 S 360 40, 400 60"/><path d="M0 90 C 90 60, 170 120, 250 90 S 360 60, 400 80"/></svg>
<span class="ad-copy"><span class="ad-top">${logo}${label}</span>${c.kicker ? `<span class="ad-kicker">${esc(c.kicker)}</span>` : ''}<strong>${esc(c.headline)}</strong><span class="ad-body">${esc(c.body)}</span><span class="ad-cta">${esc(c.cta)} <span aria-hidden="true">→</span></span></span></a>`;

  document.querySelectorAll('[data-ad]').forEach((slot) => { slot.innerHTML = unit(slot.dataset.ad); });

  // one native card in the feed, after the 5th story, re-added on every redraw
  addEventListener('ws:render', () => {
    const grid = document.querySelector('.grid');
    if (!grid || grid.querySelector('.ad-feed')) return;
    const cards = grid.querySelectorAll('.card');
    if (cards.length >= 5) cards[4].insertAdjacentHTML('afterend', unit('feed'));
  });

  // briefing deck: their 15 second vertical video, story-ad style
  // briefing deck: a full-screen logo and text slide, same as the other ads
  window.COIL_AD_HTML = () => unit('slide');
  // play the video only while its slide is on screen
  new MutationObserver(() => {
    document.querySelectorAll('.ad-slide video').forEach((v) => {
      const on = v.closest('.slide')?.classList.contains('on');
      if (on && v.paused) v.play().catch(() => {}); else if (!on && !v.paused) v.pause();
    });
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
