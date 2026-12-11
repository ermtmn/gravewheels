// Supabase bağlantısı (kütüphanesiz, REST): anonim giriş, kayıt eşitleme, liderlik tablosu, hesap silme.
// Anahtar "publishable" (herkese açık) anahtardır; yetki satır düzeyi güvenlik (RLS) ile korunur.
export const SUPA_URL = 'https://anoiuyflgtmdyoyuxcmf.supabase.co';
export const SUPA_KEY = 'sb_publishable_Q_-1acQpqIn1guvnGQScdA_G7dy_i3b';
const SKEY = 'gravewheels-auth';
let session = null; try { session = JSON.parse(localStorage.getItem(SKEY)); } catch (e) { }
const persist = s => { session = s; try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch (e) { } };

async function call(path, { method = 'GET', body, auth = true, headers = {}, timeout = 8000 } = {}) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), timeout);
  try {
    const h = { apikey: SUPA_KEY, 'content-type': 'application/json', ...headers };
    if (auth && session?.access_token) h.authorization = 'Bearer ' + session.access_token;
    const r = await fetch(SUPA_URL + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    const txt = await r.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
    if (!r.ok) { const err = new Error(data?.message || data?.msg || data?.error_description || r.status); err.status = r.status; throw err; }
    return data;
  } finally { clearTimeout(to); }
}
const store = d => persist({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: { id: d.user?.id } });

// oturum: yoksa anonim hesap aç, süresi dolmak üzereyse yenile
export async function ensureSession() {
  if (session?.refresh_token && session.expires_at - 60 < Date.now() / 1000) {
    try { store(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token }, auth: false })); }
    catch (e) { if (e.status === 400 || e.status === 401) persist(null); else throw e; }
  }
  if (!session?.access_token) store(await call('/auth/v1/signup', { method: 'POST', body: { data: {} }, auth: false }));
  return session;
}
export const userId = () => session?.user?.id || null;
export const accessToken = () => session?.access_token || null;

export async function saveProfile(nick, level) {
  await ensureSession();
  await call('/rest/v1/profiles?on_conflict=id', { method: 'POST', body: { id: userId(), nick: (nick || 'Player').slice(0, 16), level, updated_at: new Date().toISOString() }, headers: { prefer: 'resolution=merge-duplicates,return=minimal' } });
}
export async function pushSave(data) {
  await ensureSession();
  await call('/rest/v1/saves?on_conflict=id', { method: 'POST', body: { id: userId(), data, updated_at: new Date().toISOString() }, headers: { prefer: 'resolution=merge-duplicates,return=minimal' } });
}
export async function pullSave() {
  await ensureSession();
  const r = await call(`/rest/v1/saves?id=eq.${userId()}&select=data,updated_at`);
  return r?.[0] || null;
}
export async function fetchBoard(period, limit = 50) {
  const r = await call(`/rest/v1/leaderboard?period=eq.${encodeURIComponent(period)}&select=nick,level,pts,wins,user_id&order=pts.desc&limit=${limit}`, { auth: false });
  return r || [];
}
export async function myRank(period) {
  if (!userId()) return null;
  const me = await call(`/rest/v1/scores?period=eq.${encodeURIComponent(period)}&user_id=eq.${userId()}&select=pts`, { auth: false });
  if (!me?.length) return null;
  const above = await call(`/rest/v1/scores?period=eq.${encodeURIComponent(period)}&pts=gt.${me[0].pts}&select=user_id`, { auth: false, headers: { prefer: 'count=exact', range: '0-0' } });
  return { pts: me[0].pts, rank: null, above };
}
export async function deleteAccount() {
  await ensureSession();
  await call('/rest/v1/rpc/delete_my_account', { method: 'POST', body: {} });
  persist(null);
}
