// Sunucunun Supabase bağlantısı: oyuncu kimliğini doğrular, seri puanlarını ve maç kaydını yazar.
// Ortam değişkenleri (Render panelinde): SUPABASE_URL, SUPABASE_SECRET_KEY (gizli anahtar — asla istemciye gitmez)
const URL_ = process.env.SUPABASE_URL || 'https://anoiuyflgtmdyoyuxcmf.supabase.co';
const SECRET = process.env.SUPABASE_SECRET_KEY || '';
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Q_-1acQpqIn1guvnGQScdA_G7dy_i3b';
export const dbEnabled = !!SECRET;

async function call(path, { method = 'GET', body, key = SECRET, bearer } = {}) {
  const h = { apikey: key, 'content-type': 'application/json' };
  if (bearer) h.authorization = 'Bearer ' + bearer; else if (key.startsWith('eyJ')) h.authorization = 'Bearer ' + key; // eski tip service_role JWT
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(URL_ + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    const t = await r.text(); if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null;
  } finally { clearTimeout(to); }
}
// istemcinin gönderdiği oturum anahtarından kullanıcı kimliği (sahte kimlikle puan yazılamaz)
export async function verifyUser(token) {
  if (!token || typeof token !== 'string' || token.length > 4000) return null;
  try { const u = await call('/auth/v1/user', { key: PUB, bearer: token }); return u?.id || null; } catch (e) { return null; }
}
export async function addPoints(userId, keys, pts, won) {
  if (!dbEnabled || !userId) return;
  await call('/rest/v1/rpc/add_points', { method: 'POST', body: { p_user: userId, p_week: keys.week, p_month: keys.month, p_pts: Math.max(0, Math.min(60, Math.round(pts))), p_won: !!won } });
}
export async function logMatch(room, humans, bots, result) {
  if (!dbEnabled) return;
  await call('/rest/v1/matches', { method: 'POST', body: { room, humans, bots, result } });
}
export async function reportPlayer(r) {
  if (!dbEnabled) return;
  await call('/rest/v1/reports', { method: 'POST', body: r });
}
