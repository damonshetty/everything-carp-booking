// Local test server for the Next app. Binds 127.0.0.1 only (never all interfaces).
// It stamps the real socket remote address into x-ec-remote-addr after deleting any client-sent copy,
// so routes can check the caller is loopback without trusting Host or X-Forwarded-For.
import http from 'node:http'; import { randomBytes } from 'node:crypto'; import next from 'next';
const port = +(process.env.PORT || 3100); const host = '127.0.0.1';
// A1: random per-start secret, kept only in this process; the route trusts x-ec-remote-addr only when it carries it.
const STAMP = randomBytes(32).toString('hex'); process.env.EC_SOCKET_STAMP = STAMP;
const app = next({ dev: false, hostname: host, port }); const handle = app.getRequestHandler();
await app.prepare();
http.createServer((req, res) => { delete req.headers['x-ec-remote-addr']; delete req.headers['x-ec-socket-stamp']; req.headers['x-ec-socket-stamp'] = STAMP; req.headers['x-ec-remote-addr'] = req.socket.remoteAddress || ''; handle(req, res); })
  .listen(port, host, () => console.log(`ready on http://${host}:${port}`));
