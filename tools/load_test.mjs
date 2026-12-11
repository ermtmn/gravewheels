// Sunucu testi: N sanal oyuncu bağlanır, eşleşir, rastgele sürer; mesaj boyutu ve gecikme ölçülür
const URL = process.argv[2] || 'ws://localhost:2567', N = +(process.argv[3] || 3), SECS = +(process.argv[4] || 20);
const layout = process.argv[5] || '';
let bytes = 0, snaps = 0; const stats = {};
function client(i) {
  return new Promise(res => {
    const ws = new WebSocket(URL); let me = null, seq = 0, rtt = [];
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 1, name: 'Test' + i, carKey: ['Pickup', 'Sports', 'Truck'][i % 3], loadout: { front: { type: 'spikes', level: 2 } }, level: 10, layout }));
    ws.onmessage = ev => {
      bytes += ev.data.length; const m = JSON.parse(ev.data);
      if (m.t === 'welcome') { stats.layoutOk = m.layoutOk; ws.send(JSON.stringify({ t: 'quick' })); }
      if (m.t === 'lobby' && i === 0 && m.players.length === N && !stats.started) { stats.started = true; ws.send(JSON.stringify({ t: 'start' })); }
      if (m.t === 'round') { me = m.me; stats.cars = m.cars.length; stats.round = m.round; }
      if (m.t === 's') { snaps++; if (i === 0) { stats.last = m.c[me]; stats.alive = m.c.filter(c => c[12] & 1).length; stats.events = (stats.events || 0) + (m.e ? m.e.length : 0); } }
      if (m.t === 'pong') rtt.push(performance.now() - m.c);
      if (m.t === 'rend') { stats.rend = (stats.rend || 0) + 1; stats.order = m.order.map(o => o.id).join(','); }
    };
    const iv = setInterval(() => { if (ws.readyState === 1) { ws.send(JSON.stringify({ t: 'in', s: seq++, i: [1, Math.sin(seq / 20), seq % 50 < 10] })); if (seq % 30 === 0) ws.send(JSON.stringify({ t: 'ping', c: performance.now() })); } }, 33);
    setTimeout(() => { clearInterval(iv); ws.close(); res(rtt); }, SECS * 1000);
  });
}
const t0 = Date.now();
const rtts = await Promise.all(Array.from({ length: N }, (_, i) => client(i)));
const s = (Date.now() - t0) / 1000;
console.log(JSON.stringify({ ...stats, snapsPerClientPerSec: +(snaps / N / s).toFixed(1), kBps: +(bytes / N / s / 1024).toFixed(1), rttMs: +(rtts.flat().reduce((a, b) => a + b, 0) / Math.max(1, rtts.flat().length)).toFixed(1) }));
