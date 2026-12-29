// What Bluesky calls when somebody opens our feed: a page of post addresses from the ranked list (api/pool).
import { build } from './pool.mjs';
export const FEED = 'at://did:plc:ci7uzry2dlmwzju3aye3rkay/app.bsky.feed.generator/clean-energy';
let mem = null;
async function pool() {
  if (mem && Date.now() - mem.at < 5 * 6e4) return mem.d;
  try {
    const r = await fetch('https://news.serpentine.ca/api/pool', { signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error(String(r.status));
    mem = { at: Date.now(), d: await r.json() };
  } catch { if (!mem) mem = { at: Date.now(), d: await build() }; }
  return mem.d;
}
export default async function handler(req, res) {
  const q = req.query || {};
  if (q.feed && q.feed !== FEED) return res.status(400).json({ error: 'UnsupportedAlgorithm', message: 'Unknown feed' });
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 50)), from = Math.max(0, parseInt(q.cursor, 10) || 0);
  try {
    const { feed } = await pool(), page = feed.slice(from, from + limit);
    res.status(200).json({ feed: page.map((post) => ({ post })), ...(from + limit < feed.length ? { cursor: String(from + limit) } : {}) });
  } catch { res.status(503).json({ error: 'Unavailable', message: 'Try again shortly' }); }
}
