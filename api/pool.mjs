// The ranked list behind our Bluesky feed "Clean Energy News" (owner, 2026-12-29). Runs on the web host, not on the Mac.
// It searches public Bluesky posts, keeps the good ones and ranks them by reactions and age. Our own posts are mixed in,
// and the feed's description says so. No keys, no accounts, nothing stored. Cached for 10 minutes.
const API = 'https://api.bsky.app/xrpc/', OURS = 'did:plc:ci7uzry2dlmwzju3aye3rkay';
const QUERIES = ['"heat pump"', '"heat pumps"', '"solar panels"', '"solar power"', '"solar farm"', '"wind farm"', '"offshore wind"', '"battery storage"', '"electric vehicles"', '"EV charging"', '"electric bus"', '"electric buses"', '"renewable energy"', '"clean energy"', 'geothermal energy', '"balcony solar"', '"energy storage"', '"electric cars"'];
// A post must be about the subject itself, not only mention it in passing.
const TOPIC = /\b(heat pumps?|solar|wind (farms?|power|turbines?|energy)|offshore wind|batter(y|ies)|EVs?|electric (vehicles?|cars?|bus(es)?|trucks?|trains?|ferr(y|ies))|charg(er|ers|ing)|renewables?|clean energy|geothermal|energy storage|power grid|net[- ]zero|electrif\w+)\b/gi;
const SKIP = /\b(porn|nsfw|onlyfans|18\+|crypto|bitcoin|airdrop|giveaway|promo code|discount|coupon|% off|affiliate|sponsored|dropship|horoscope|deal alert|sale ends|buy now|shop now|order now)\b/i;
const get = async (m, q) => { const r = await fetch(`${API}${m}?${new URLSearchParams(q)}`, { headers: { 'User-Agent': 'clean-energy-feed' }, signal: AbortSignal.timeout(7000) }); if (!r.ok) throw new Error(`${m} ${r.status}`); return r.json(); };
const labelled = (x) => (x?.labels || []).length > 0; // adult, spam and "signed-in readers only" are all labels
const hours = (p) => Math.max(0, (Date.now() - Date.parse(p.indexedAt)) / 36e5);
const love = (p) => (p.likeCount || 0) + 2 * (p.repostCount || 0) + (p.quoteCount || 0) + 0.5 * (p.replyCount || 0);

export async function build() {
  const since = new Date(Date.now() - 48 * 36e5).toISOString();
  const [ownRes, ...found] = await Promise.allSettled([
    get('app.bsky.feed.getAuthorFeed', { actor: OURS, limit: '60', filter: 'posts_no_replies' }),
    ...QUERIES.map((q) => get('app.bsky.feed.searchPosts', { q, sort: 'top', limit: '60', lang: 'en', since }))]);
  const seen = new Set(), per = {}, texts = new Set(), links = new Set();
  const linkOf = (p) => p.record?.embed?.external || p.record?.embed?.media?.external;
  const about = (p) => new Set((`${p.record?.text || ''} ${linkOf(p)?.title || ''}`.match(TOPIC) || []).map((x) => x.toLowerCase())).size;
  const others = found.flatMap((r) => (r.status === 'fulfilled' ? r.value.posts || [] : []))
    .filter((p) => {
      const t = p.record?.text || '';
      if (seen.has(p.uri) || p.author.did === OURS || p.record?.reply || labelled(p) || labelled(p.author) || SKIP.test(t)) return false;
      seen.add(p.uri);
      return love(p) >= 5 && about(p) >= (linkOf(p) ? 1 : 2) && t.length >= 40;
    })
    .map((p) => ({ p, s: love(p) ** 0.8 / (hours(p) + 3) ** 1.2 })).sort((a, b) => b.s - a.s)
    .filter(({ p }) => { // at most 2 posts by one person, and the same text or article once
      const k = p.record.text.toLowerCase().replace(/https?:\S+|[^a-z]+/g, '').slice(0, 60);
      const u = (linkOf(p)?.uri || '').replace(/^https?:\/\/(www\.)?|[?#].*$|\/$/g, '');
      if (texts.has(k) || (u && links.has(u))) return false; texts.add(k); if (u) links.add(u); per[p.author.did] = (per[p.author.did] || 0) + 1; return per[p.author.did] <= 2; })
    .map(({ p }) => p.uri);
  const own = (ownRes.status === 'fulfilled' ? ownRes.value.feed : []).filter((f) => !f.reason && hours(f.post) < 72 && f.post.record?.embed && about(f.post) >= 1)
    .map((f) => ({ uri: f.post.uri, s: (love(f.post) + 1) / (hours(f.post) + 6) })).sort((a, b) => b.s - a.s).map((x) => x.uri);
  const feed = []; // one of ours in every six, starting third
  let o = 0; for (const uri of others.slice(0, 150)) { if (feed.length % 6 === 2 && o < own.length) feed.push(own[o++]); feed.push(uri); }
  if (!feed.length) feed.push(...own);
  return { updated: new Date().toISOString(), searchesOk: found.filter((r) => r.status === 'fulfilled').length, searches: QUERIES.length, others: others.length, ours: o, feed };
}

export default async function handler(req, res) {
  const d = await build().catch(() => null);
  if (!d?.feed.length) { res.setHeader('Cache-Control', 'no-store'); return res.status(503).json({ error: 'Unavailable' }); }
  // a poor refresh is kept for one minute only
  res.setHeader('Cache-Control', `public, s-maxage=${d.searchesOk >= d.searches / 2 ? 600 : 60}, stale-while-revalidate=86400, stale-if-error=86400`);
  res.status(200).json(d);
}
