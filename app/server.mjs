// Local test server for the Next app. Binds 127.0.0.1 only (never all interfaces).
// It stamps the real socket remote address into x-ec-remote-addr after deleting any client-sent copy,
// so routes can check the caller is loopback without trusting Host or X-Forwarded-For.
import http from 'node:http'; import next from 'next';
const port = +(process.env.PORT || 3100); const host = '127.0.0.1';
const app = next({ dev: false, hostname: host, port }); const handle = app.getRequestHandler();
await app.prepare();
http.createServer((req, res) => { delete req.headers['x-ec-remote-addr']; req.headers['x-ec-remote-addr'] = req.socket.remoteAddress || ''; handle(req, res); })
  .listen(port, host, () => console.log(`ready on http://${host}:${port}`));
