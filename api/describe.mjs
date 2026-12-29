import { FEED } from './skeleton.mjs';
export default function handler(req, res) { res.status(200).json({ did: 'did:web:news.serpentine.ca', feeds: [{ uri: FEED }] }); }
