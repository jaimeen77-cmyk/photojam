// PC 앱이 시놀로지와 실제로 주고받는 부분. 규칙은 web/synology-core.js에 있다(앱을 모을 때 www/로 복사된다).
const http = require('node:http'), https = require('node:https'), tls = require('node:tls');
const { Nas, NasError, parseAddress, nasService } = require('./www/synology-core.js');

// 시놀로지는 처음에 자체 서명 인증서를 쓴다. 공인 인증서가 아니면 사용자가 허락한 지문과 같을 때만 연결하고,
// 확인이 끝나기 전에는 비밀번호를 포함해 아무것도 보내지 않는다.
class PinAgent extends https.Agent {
  constructor(pin) { super({ keepAlive: true, maxSockets: 6 }); this.pin = pin; }
  createConnection(o, cb) {
    const s = tls.connect({ ...o, servername: o.servername || undefined, rejectUnauthorized: false });
    let done = false; const end = (e, v) => { if (!done) { done = true; cb(e, v); } };
    s.once('secureConnect', () => {
      const fp = s.getPeerCertificate()?.fingerprint256;
      if (s.authorized || (fp && fp === this.pin)) return end(null, s);
      s.destroy(); end(new NasError('cert', { fingerprint: fp || '', changed: !!this.pin }));
    });
    s.once('error', end); s.setTimeout(15000, () => { if (!done) s.destroy(new NasError('timeout')); });
  }
}

function transport(base, pin) {
  const mod = base.startsWith('https:') ? https : http, agent = mod === https ? new PinAgent(pin) : new http.Agent({ keepAlive: true, maxSockets: 6 });
  let closed = false;
  const send = o => once(o).catch(e => {
    if (!e.stale || closed) { if (e.code === 'network' && !closed) console.error('시놀로지 연결 오류:', e.detail); throw e; }
    for (const l of Object.values(agent.freeSockets)) for (const s of [...l]) s.destroy(); return once(o);
  });
  const once = ({ method, url, headers, body, onProgress, idle, cut }) => new Promise((ok, no) => {
    const h = { ...headers }; if (body) h['Content-Length'] = body.reduce((n, b) => n + b.length, 0);
    let answered = false; const req = mod.request(url, { method, headers: h, agent }, res => {
      answered = true;
      const parts = [], total = +res.headers['content-length'] || 0; let got = 0;
      const end = () => { const data = Buffer.concat(parts); ok({ status: res.statusCode, location: res.headers.location, type: String(res.headers['content-type'] || ''), data, text: () => data.toString('utf8') }); };
      res.on('data', d => { parts.push(d); got += d.length; onProgress?.(got, total); if (cut && got >= cut) { end(); if (got !== total) req.destroy(); } }); // cut: 앞부분만 필요할 때
      res.on('error', no); res.on('aborted', () => no(new NasError('network')));
      res.on('end', end);
    });
    req.setTimeout(idle, () => req.destroy(new NasError('timeout')));
    // 열어 두고 다시 쓰던 연결은 시놀로지가 막 닫았을 수 있다. 답이 오기 전에 끊겼으면 새 연결로 한 번 더 보낸다(stale)
    req.on('error', e => no(e instanceof NasError ? e : new NasError(e.code === 'EPROTO' || /wrong version number|SSL/i.test(e.message) ? 'not-https' : 'network', { detail: e.code, stale: req.reusedSocket && !answered && ['ECONNRESET', 'EPIPE', 'ECONNABORTED'].includes(e.code) })));
    for (const b of body || []) req.write(b);
    req.end();
  });
  return { send, close: () => { closed = true; agent.destroy(); } };
}
module.exports = { Nas, NasError, parseAddress, nasService, transport };
