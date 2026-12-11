// Küçük, bağımlılıksız WebSocket sunucusu (RFC 6455): yalnızca metin mesajları, ping/pong ve kapanış.
// Oyun JSON mesajları gönderdiği için bu kadarı yeterli; dış kütüphane gerektirmez.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MSG = 64 * 1024; // istemciden gelen mesaj sınırı

export class Socket extends EventEmitter {
  constructor(sock) {
    super(); this.sock = sock; this.buf = Buffer.alloc(0); this.open = true; this.frag = null;
    sock.setNoDelay(true);
    sock.on('data', d => this._data(d));
    sock.on('close', () => this._closed());
    sock.on('error', () => this._closed());
  }
  send(str) {
    if (!this.open) return;
    const p = Buffer.from(str), n = p.length;
    let h;
    if (n < 126) h = Buffer.from([0x81, n]);
    else if (n < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(n, 2); }
    else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    try { this.sock.write(Buffer.concat([h, p])); } catch (e) { this._closed(); }
  }
  close(code = 1000) { if (!this.open) return; const b = Buffer.alloc(4); b[0] = 0x88; b[1] = 2; b.writeUInt16BE(code, 2); try { this.sock.end(b); } catch (e) { } this._closed(); }
  get buffered() { return this.sock.writableLength; }
  _closed() { if (!this.open) return; this.open = false; try { this.sock.destroy(); } catch (e) { } this.emit('close'); }
  _data(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1], fin = b0 & 0x80, op = b0 & 0x0f, masked = b1 & 0x80;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; const big = this.buf.readBigUInt64BE(2); if (big > BigInt(MAX_MSG)) return this.close(1009); len = Number(big); off = 10; }
      if (len > MAX_MSG) return this.close(1009);
      if (!masked) return this.close(1002); // istemci çerçeveleri maskeli olmalı
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4), p = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);
      if (op === 0x8) return this.close();
      if (op === 0x9) { try { this.sock.write(Buffer.concat([Buffer.from([0x8a, p.length]), p])); } catch (e) { } continue; }
      if (op === 0xa) continue;
      if (op === 0x1 || op === 0x0) {
        if (op === 0x1) this.frag = [p]; else if (this.frag) this.frag.push(p); else continue;
        const total = this.frag.reduce((s, x) => s + x.length, 0); if (total > MAX_MSG) return this.close(1009);
        if (fin) { const msg = Buffer.concat(this.frag).toString('utf8'); this.frag = null; this.emit('message', msg); }
      }
    }
  }
}

// http sunucusuna WebSocket desteği ekler
export function attach(server, onConnection) {
  server.on('upgrade', (req, sock) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { sock.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    onConnection(new Socket(sock), req);
  });
}
