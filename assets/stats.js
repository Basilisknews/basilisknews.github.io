// Reads Serpentine News's anonymous counters and draws the stats page.
// The counter service allows about 30 reads per 10 seconds, so reads are paced.
// Whoever opens this page is the owner: never count this device's visits to the site.
try { localStorage.setItem('bsk-notrack', '1'); } catch {}
(async () => {
  const NS = 'basilisknews', API = 'https://abacus.jasoncameron.dev';
  const S = JSON.parse(document.getElementById('stats-data').textContent);
  const $ = (s) => document.querySelector(s);
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null ? '0' : n.toLocaleString('en-CA'));
  try { localStorage.setItem('bsk-notrack', '1'); } catch {} // the owner's own visits never count

  let last = 0;
  const get = async (k) => {
    const wait = Math.max(0, last + 450 - Date.now()); last = Date.now() + wait;
    if (wait) await new Promise((r) => setTimeout(r, wait));
    // a refused read (429) waits and tries again, so a live number is never mixed with an older saved one
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(`${API}/get/${NS}/${k.toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, 60)}`);
        if (r.status === 429) { await new Promise((res) => setTimeout(res, 4000)); last = Date.now(); continue; }
        return r.status === 404 ? 0 : r.ok ? (await r.json()).value ?? 0 : null;
      } catch { return null; }
    }
    return null;
  };
  const set = (sel, v) => { const el = $(sel); if (el) el.textContent = fmt(v); };

  const draw = async (get) => {
  // 1. headline numbers and the last 14 days
  const days = [...Array(14)].map((_, i) => new Date(Date.now() - (13 - i) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })); // Toronto days, as the counters use
  const total = await get('v-total'); set('#t-total', total);
  const perDay = [];
  for (const d of days) perDay.push((await get(`d-${d}`)) || 0);
  set('#t-today', perDay[13]); set('#t-week', perDay.slice(7).reduce((a, b) => a + b, 0));
  const max = Math.max(1, ...perDay);
  $('#days').innerHTML = perDay.map((v, i) => `<div class="sbar" title="${days[i]}: ${v} views"><span class="sval">${v || ''}</span><i style="height:${(v / max) * 100}%"></i><span class="slab">${new Date(days[i] + 'T12:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</span></div>`).join('');

  // visits per day against the 2,500 goal (counted from Dec 8)
  const vis = [];
  for (const d of days) vis.push((await get(`s-${d}`)) || 0);
  const MILES = [2500, 10000, 100000], next = MILES.find((m) => m > Math.max(...vis)) || 100000;
  const vmax = Math.max(1, ...vis);
  $('#visits').innerHTML = vis.map((v, i) => `<div class="sbar" title="${days[i]}: ${v} visits"><span class="sval">${v || ''}</span><i style="height:${(v / vmax) * 100}%"></i><span class="slab">${new Date(days[i] + 'T12:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</span></div>`).join('');
  set('#t-real', await get(`h-${days[13]}`)); set('#t-utoday', await get(`u-${days[13]}`)); set('#t-vtoday', vis[13]); set('#t-vweek', vis.slice(7).reduce((a, b) => a + b, 0));
  const wk = vis.slice(7).reduce((a, b) => a + b, 0), prev = vis.slice(0, 7).reduce((a, b) => a + b, 0);
  const growth = prev ? Math.round((wk / prev - 1) * 100) : null;
  $('#goal-line').innerHTML = `Today so far: <strong>${fmt(vis[13])}</strong> visits. Yesterday: <strong>${fmt(vis[12])}</strong>. This week vs last: <strong>${growth == null ? '-' : (growth >= 0 ? '+' : '') + growth + '%'}</strong>. Next milestone: <strong>${fmt(next)}</strong> a day (${fmt(Math.round(next / Math.max(1, vis[12])))} times yesterday); goal 100,000 daily readers.`;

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

  // 3. engagement
  for (const [k, sel] of [['c-briefing', '#e-brief'], ['c-story-open', '#e-open'], ['c-source', '#e-source'], ['c-share', '#e-share'], ['c-react', '#e-react'], ['c-follow', '#e-follow']]) set(sel, await get(k));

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
  };
  const when = (d) => new Date(d).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  // instant: the snapshot saved at the last site update
  let C = null;
  try {
    C = await (await fetch('assets/counts.json', { cache: 'no-store' })).json();
    await draw(async (k) => C.values[k] ?? 0);
    $('#updated').textContent = `Site counts from ${when(C.updated)}, refreshing live…`;
  } catch {}

  let socialsAt = null;
  // Social accounts: followers and last-7-day numbers per network (assets/socials.json, written by tools/social-stats.mjs)
  try {
    const S = await (await fetch('assets/socials.json', { cache: 'no-store' })).json(); socialsAt = S.updated;
    const NAMES = { youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', bluesky: 'Bluesky', mastodon: 'Mastodon' };
    const nets = Object.entries(S.networks);
    const first = S.history[0] || {}, last = S.history[S.history.length - 1] || {};
    const growth = (k) => (S.history.length > 1 && first[k] != null && last[k] != null ? last[k] - first[k] : null);
    const tot = (f) => nets.reduce((n, [, v]) => n + (v.ok ? Number(f(v)) || 0 : 0), 0);
    const g = (n) => (n == null ? '' : ` <span class="muted small">${n >= 0 ? '+' : ''}${n} since ${esc(S.history[0].day.slice(5))}</span>`);
    const views = (v) => v.week?.views ?? v.week?.videoViews;
    const f = (n) => (n == null ? '-' : fmt(n));
    $('#socials').innerHTML = `<div class="stiles">${[
      ['Followers, all networks', tot((v) => v.followers)],
      ['Posts, last 7 days', tot((v) => v.week?.posts)],
      ['Views, last 7 days', tot(views)],
      ['Likes, last 7 days', tot((v) => v.week?.likes)],
      ['Comments, last 7 days', tot((v) => v.week?.comments)],
    ].map(([k, n]) => `<div class="stile"><span class="eyebrow">${k}</span><strong>${fmt(n)}</strong></div>`).join('')}</div>
<div class="stable"><table><thead><tr><th>Network</th><th>Followers</th><th>Posts (7 days)</th><th>Views (7 days)</th><th>Reach (7 days)</th><th>Likes</th><th>Comments</th><th>Shares</th><th>Profile visits</th><th>All-time posts</th></tr></thead><tbody>${nets.map(([k, v]) => v.ok
      ? `<tr><td><a href="${esc(v.url || '#')}" target="_blank" rel="noopener">${NAMES[k] || k}</a> <span class="muted small">${esc(v.name || '')}</span></td><td>${f(v.followers)}${g(growth(k))}</td><td>${f(v.week?.posts)}</td><td>${f(views(v))}</td><td>${f(v.week?.reach)}</td><td>${f(v.week?.likes)}</td><td>${f(v.week?.comments)}</td><td>${f(v.week?.shares ?? v.week?.reposts)}</td><td>${f(v.week?.profileViews)}</td><td>${f(v.posts)}</td></tr>`
      : `<tr><td>${NAMES[k] || k}</td><td colspan="9" class="muted small">Couldn't read it: ${esc(v.error || '')}</td></tr>`).join('')}</tbody></table></div>
<p class="muted small">Views: YouTube is the views so far on Shorts posted in the last 7 days; Instagram is all views in the last 7 days; Facebook is video views in the last 7 days. Posts count every post, Reels included. Blank means the network doesn't share that number. Updated ${when(S.updated)}</p>`;
  } catch {}

  // Reels: views, reach, likes and watch time for each daily Reel (assets/reels.json, written by social.js)
  try {
    const R = await (await fetch('assets/reels.json', { cache: 'no-store' })).json();
    const sec = (ms) => (ms ? `${(ms / 1000).toFixed(1)}s` : '-');
    // Question Reels vs fact Reels: averages per Reel, so the two formats can be compared fairly
    const isQ = (x) => x.kind === 'question' || /-q$/.test(x.key || '');
    const cmts = (x) => (x.ig?.comments || 0) + (x.yt?.comments || 0);
    const avg = (rows, f) => { const v = rows.map(f).filter((n) => typeof n === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const one = (n, d = 0) => (n == null ? '-' : n.toFixed(d));
    const cmp = [['Picture and voice videos', R.reels.filter((x) => x.kind === 'film')], ['Question Reels', R.reels.filter(isQ)], ['Fact Reels', R.reels.filter((x) => !isQ(x) && x.kind !== 'film')]].map(([name, rows]) => `<tr><td>${name}</td><td>${rows.length}</td><td>${one(avg(rows, (x) => x.yt?.views))}</td><td>${one(avg(rows, (x) => x.ig?.views))}</td><td>${one(avg(rows, (x) => x.fb?.fb_reels_total_plays))}</td><td>${rows.reduce((a, x) => a + cmts(x), 0)}</td><td>${one(avg(rows, (x) => (x.ig?.likes || 0) + (x.yt?.likes || 0)), 1)}</td><td>${(() => { const w = avg(rows, (x) => x.ig?.ig_reels_avg_watch_time || undefined); return w == null ? '-' : (w / 1000).toFixed(1) + 's'; })()}</td></tr>`).join('');
    const tag = (x) => x.kind === 'film' ? '<span class="rtag rq">Video</span>' : isQ(x) ? '<span class="rtag rq">Question</span>' : '<span class="rtag">Fact</span>';
    let tests = '';
    try {
      const T = await (await fetch('assets/film-tests.json', { cache: 'no-store' })).json();
      const side = (t, s) => `${esc(s.label)}: ${s.typical == null ? 'no result yet' : `${fmt(s.typical)} views`} <span class="muted small">(${s.films} videos)</span>${t.winner === s.arm ? ' <strong>winner</strong>' : ''}`;
      tests = `<h3>What the picture and voice videos are testing</h3><div class="stable"><table><thead><tr><th>Test</th><th>One way</th><th>Other way</th><th>Result</th></tr></thead><tbody>${Object.values(T.tests).map((t) => `<tr><td>${esc(t.ask)}</td><td>${side(t, t.sides[0])}</td><td>${side(t, t.sides[1])}</td><td>${t.winner ? 'Winner found' : t.status === 'collecting' ? 'Still collecting' : 'Too close to call'}</td></tr>`).join('')}</tbody></table></div><p class="muted small">${T.posted} videos posted, ${T.judged} old enough to judge (48 hours). Each side needs ${T.perSide}. Views are YouTube and Instagram together, for a typical video. Winners are used automatically.</p>`;
    } catch {}
    $('#reels').innerHTML = tests + (R.reels.length ? `<div class="stable"><table><thead><tr><th>Format</th><th>Reels</th><th>Avg YouTube views</th><th>Avg Instagram views</th><th>Avg Facebook plays</th><th>Comments</th><th>Avg likes</th><th>Avg watch</th></tr></thead><tbody>${cmp}</tbody></table></div>
<p class="muted small">Averages per Reel over the last 21 days. Comments are Instagram and YouTube together. Newer Reels have had less time to collect views.</p>
<div class="stable"><table><thead><tr><th>Day</th><th>Type</th><th>Reel</th><th>Instagram views</th><th>Reach</th><th>Likes</th><th>Shares</th><th>Saves</th><th>Avg watch</th><th>Facebook plays</th><th>YouTube views</th><th>Comments</th></tr></thead><tbody>${R.reels.map((x) => `<tr><td class="muted">${esc(x.day.slice(5))}</td><td>${tag(x)}</td><td>${esc(x.hook || x.headline)}${x.ask ? `<br><span class="muted small">Asks: ${esc(x.ask)}</span>` : ''}</td><td>${fmt(x.ig?.views)}</td><td>${fmt(x.ig?.reach)}</td><td>${fmt(x.ig?.likes)}</td><td>${fmt(x.ig?.shares)}</td><td>${fmt(x.ig?.saved)}</td><td>${sec(x.ig?.ig_reels_avg_watch_time)}${x.length ? ` of ${x.length}s` : ''}</td><td>${fmt(x.fb?.fb_reels_total_plays)}</td><td>${x.yt ? `${fmt(x.yt.views)}${x.yt.privacy === 'private' ? ' <span class="muted small">(private until approved)</span>' : ''}` : '-'}</td><td>${fmt(cmts(x))}</td></tr>`).join('')}</tbody></table></div>
<p class="muted small">Avg watch is how long people kept watching before swiping on. Under 3 seconds means the hook isn't stopping them. Updated ${when(R.updated)}</p>` : '<p class="muted small">No Reels yet.</p>');
  } catch {}

  // readers: assets/insights.json, written at each build by lib/insights.js
  try {
    const I = await (await fetch('assets/insights.json', { cache: 'no-store' })).json();
    const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');
    const sum = (o) => Object.values(o || {}).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0);
    const hr = (h) => new Date(2000, 0, 1, h).toLocaleTimeString('en-CA', { hour: 'numeric' });
    const bars = (pairs, label) => { const m = Math.max(1, ...pairs.map((x) => x[1])); return `<div class="hbars">${pairs.map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><i style="width:${(v / m) * 100}%"></i><b>${fmt(v)}</b></div>`).join('')}</div>`; };
    const tileH = (v, l) => `<div class="stile"><span class="eyebrow">${l}</span><strong>${v}</strong></div>`;
    const reads = sum(Object.fromEntries(Object.entries(I.topics || {}).map(([k, o]) => [k, o.reads])));
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const src = Object.entries(I.sources || {}).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
    const ft = I.feedTest || {}, r = ft.ranked || {}, l = ft.latest || {};
    const verdict = r.seen >= 200 && l.seen >= 50 ? (r.rate > l.rate ? `The ranked feed is ahead: ${r.rate}% of cards clicked vs ${l.rate}% for newest first.` : `Newest first is ahead (${l.rate}% vs ${r.rate}%). The ranking needs work.`) : 'Not enough cards seen yet to call it.';
    $('#insights').innerHTML = `<div class="stiles">${tileH(fmt(I.sessions), 'Visits, all time')}${tileH(pct(I.multiPage, I.sessions), 'Read more than 1 page')}${tileH(pct(I.returning, I.returning + I.newVisitors), 'Returning readers')}${tileH(pct(I.device?.mobile, I.device?.mobile + I.device?.desktop), 'On phones')}${tileH(fmt(I.nextStory), 'Went on to another story')}</div>
<h3>Where visits come from</h3>${src.length ? bars(src.map(([k, v]) => [k[0].toUpperCase() + k.slice(1), v])) : '<p class="muted small">No visits counted yet.</p>'}
<h3>When readers visit <span class="muted small">their local time</span></h3>
<div class="sbars hours">${(I.hours || []).map((v, h) => { const m = Math.max(1, ...I.hours); return `<div class="sbar" title="${hr(h)}: ${v} visits"><span class="sval">${v || ''}</span><i style="height:${(v / m) * 100}%"></i><span class="slab">${h % 3 ? '' : hr(h)}</span></div>`; }).join('')}</div>
<p class="small">${I.bestHours?.length ? `Busiest hours: <strong>${I.bestHours.map(hr).join(', ')}</strong>. The post lab tests posting times on each platform too.` : ''} ${(I.weekdays || []).some(Boolean) ? `Busiest day: <strong>${DAYS[I.weekdays.indexOf(Math.max(...I.weekdays))]}</strong>.` : ''}</p>
<h3>How stories are read</h3>
<div class="stiles">${[25, 50, 75, 100].map((d) => tileH(pct(I.depth?.[d], reads), d === 100 ? 'Reached the end' : `Read ${d}%`)).join('')}</div>
${bars(Object.entries(I.dwell || {}).map(([k, v]) => [`${k} sec`, v]))}
<h3>Topics</h3><div class="stable"><table><thead><tr><th>Topic</th><th>Seen in feed</th><th>Click rate</th><th>Story reads</th><th>Read 30 sec+</th></tr></thead><tbody>${Object.entries(I.topics || {}).sort((a, b) => (b[1].rate ?? -1) - (a[1].rate ?? -1)).map(([t, o]) => `<tr><td>${esc(t)}</td><td>${fmt(o.seen)}</td><td>${o.rate != null ? o.rate + '%' : '-'}</td><td>${fmt(o.reads)}</td><td>${o.engagedShare != null ? o.engagedShare + '%' : '-'}</td></tr>`).join('')}</tbody></table></div>
<h3>The home feed</h3><div class="stable"><table><thead><tr><th>Position</th><th>Seen</th><th>Clicked</th><th>Click rate</th></tr></thead><tbody>${Object.entries(I.positions || {}).map(([p, o]) => `<tr><td>${p === '1' ? '1 (lead story)' : esc(p)}</td><td>${fmt(o.seen)}</td><td>${fmt(o.clicked)}</td><td>${o.rate != null ? o.rate + '%' : '-'}</td></tr>`).join('')}</tbody></table></div>
<p class="small"><strong>Feed test:</strong> ranked for each reader (${fmt(r.seen)} cards seen, ${r.rate ?? '-'}% clicked) vs newest first (${fmt(l.seen)} seen, ${l.rate ?? '-'}% clicked). ${verdict}</p>
${I.topStories?.length ? `<h3>Most clicked in the feed</h3><div class="stable"><table><thead><tr><th>Story</th><th>Seen</th><th>Click rate</th></tr></thead><tbody>${I.topStories.map((x) => `<tr><td>${esc(x.title)}</td><td>${fmt(x.seen)}</td><td>${x.rate}%</td></tr>`).join('')}</tbody></table></div>` : ''}
<p class="muted small">Numbers from ${new Date(I.updated).toLocaleString('en-CA')}.</p>`;
  } catch {}

  // post lab: which versions of posts work best on each platform (assets/lab.json, written by social.js)
  try {
    const L = await (await fetch('assets/lab.json', { cache: 'no-store' })).json();
    const NAMES = { bluesky: 'Bluesky', mastodon: 'Mastodon', facebook: 'Facebook', instagram: 'Instagram' };
    const DIM = { look: 'Card look', slot: 'Posting time', hook: 'Opening line', lead: 'Opening line', first: 'Opening line', tags: 'Hashtags', cta: 'Call to action', body: 'Summary length', ending: 'Ending' };
    $('#lab').innerHTML = Object.entries(L.platforms).map(([net, P]) => `<h3>${NAMES[net] || net} <span class="muted small">${P.posts} posts, ${P.scored} scored${P.avg != null ? `, average score ${P.avg}` : ''}</span></h3>
      <div class="stable"><table><thead><tr><th>Test</th><th>Option</th><th>Posts</th><th>Avg score</th></tr></thead><tbody>${Object.entries(P.dims).map(([dim, arms]) => {
        const top = Math.max(...arms.map((a) => a.avg ?? -1));
        return arms.map((a, i) => `<tr><td class="muted">${i ? '' : esc(DIM[dim] || dim)}</td><td>${esc(a.arm)}${a.avg != null && a.avg === top && a.n >= 3 ? ' <strong>winning</strong>' : ''}</td><td>${a.n}</td><td>${a.avg ?? '-'}</td></tr>`).join('');
      }).join('')}</tbody></table></div>`).join('') + `<p class="muted small">Updated ${new Date(L.updated).toLocaleString('en-CA')}</p>`;
  } catch {}

  // live refresh: any read the counter service refuses keeps its saved number instead of dropping to 0
  await draw(async (k) => (await get(k)) ?? C?.values?.[k] ?? 0);
  $('#updated').textContent = `Site counts live as of ${new Date().toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}${socialsAt ? `; social numbers from ${when(socialsAt)}` : ''}`;
})();
