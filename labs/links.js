/* A link is a key: sharing a document with people who have no account, kept in memory.
   A general technique with made-up limits, written for this site.

   - the token leaves the service once, in the link; only its SHA-256 is kept
   - an unknown, replaced or malformed token gets the same 404, so a guess learns nothing
   - reading and commenting have separate rate limits, counted before anything else happens */

export const LIMITS = { open: 12, comment: 4 };   // per minute
export const LIFETIME_DAYS = 7;
const MINUTE = 60_000, DAY = 86_400_000;

export const sha256 = async text => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
};
const randomToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

export class LinkService {
  constructor({ now = () => Date.now(), token = randomToken } = {}) {
    this.now = now;
    this.token = token;
    this.link = null;        // one document, one current link
    this.comments = 0;
    this.windows = new Map();
  }

  /* the owner's side */
  async share() {
    const token = this.token(), again = this.link !== null;
    this.link = { hash: await sha256(token), expires: this.now() + LIFETIME_DAYS * DAY };
    return { status: 201, note: again ? 'new link; the old one stops working' : 'link created; only its hash is kept', token };
  }

  /* the guest's side: rate limit, then token, then expiry */
  async request(action, token) {
    const wait = this.#overLimit(action);
    if (wait) return { status: 429, note: `too many requests; retry in ${wait} s`, retryAfter: wait };
    const link = this.link;
    if (!link || typeof token !== 'string' || (await sha256(token)) !== link.hash) return { status: 404, note: 'no such link' };
    if (this.now() >= link.expires) return { status: 410, note: 'this link has expired; ask for a new one' };
    if (action === 'open') return { status: 200, note: 'the document' };
    this.comments += 1;
    return { status: 201, note: 'comment saved' };
  }

  /* fixed one-minute window per action; returns the seconds left, or 0 */
  #overLimit(action) {
    const t = this.now();
    let w = this.windows.get(action);
    if (!w || t - w.start >= MINUTE) { w = { start: t, n: 0 }; this.windows.set(action, w); }
    w.n += 1;
    return w.n > LIMITS[action] ? Math.max(1, Math.ceil((w.start + MINUTE - t) / 1000)) : 0;
  }
}
