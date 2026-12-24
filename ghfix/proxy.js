// Local SNI-bypass proxy for github.com on this machine.
// Browser -> 127.0.0.1:8899 (HTTP proxy) -> TLS terminate (self-signed) -> upstream TLS WITHOUT SNI -> GitHub.
const http = require('http');
const https = require('https');
const tls = require('tls');
const net = require('net');
const fs = require('fs');
const path = require('path');
const dns = require('dns');

const PORT = 8899;
const key = fs.readFileSync(path.join(__dirname, 'key.pem'));
const cert = fs.readFileSync(path.join(__dirname, 'cert.pem'));
const secureContext = tls.createSecureContext({ key, cert });

// hosts that are blocked by SNI keyword on this network -> MITM + no-SNI upstream
const MITM_RE = /(^|\.)(github\.com|githubusercontent\.com|githubassets\.com)$/i;

const logFile = path.join(__dirname, 'proxy.log');
function log(...a) {
  try { fs.appendFileSync(logFile, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch (e) {}
}

function resolveIp(host) {
  return new Promise((resolve, reject) => {
    dns.lookup(host, { family: 4 }, (err, addr) => (err ? reject(err) : resolve(addr)));
  });
}

// plain HTTP server fed with already-decrypted TLS sockets (see below)
const inner = http.createServer((req, res) => {
  const hostHeader = req.headers.host || 'github.com';
  const host = hostHeader.split(':')[0];
  const start = async () => {
    let ip;
    try { ip = await resolveIp(host); } catch (e) { res.writeHead(502); res.end('dns fail ' + host); return; }
    const headers = Object.assign({}, req.headers);
    delete headers['proxy-connection'];
    headers['connection'] = 'close';
    const opts = {
      host: ip,
      port: 443,
      path: req.url,
      method: req.method,
      headers,
      servername: '',          // key: no SNI sent upstream
      rejectUnauthorized: false,
      agent: false,
    };
    const up = https.request(opts, (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.headers);
      upRes.pipe(res);
      upRes.on('error', () => res.destroy());
    });
    up.on('error', (e) => { log('upstream error', host, req.method, req.url, e.message); try { res.writeHead(502); res.end('upstream error'); } catch (_) {} });
    req.pipe(up);
  };
  start().catch((e) => { log('handler error', e.message); try { res.writeHead(500); res.end(); } catch (_) {} });
});

const server = http.createServer((req, res) => { res.writeHead(400); res.end('This is a CONNECT proxy'); });

server.on('connect', (req, clientSocket, head) => {
  const [host, portStr] = req.url.split(':');
  const port = Number(portStr) || 443;
  clientSocket.on('error', () => {});
  if (!MITM_RE.test(host)) {
    const up = net.connect(port, host, () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head && head.length) up.write(head);
      up.pipe(clientSocket);
      clientSocket.pipe(up);
    });
    up.on('error', (e) => { log('tunnel error', host, e.message); clientSocket.destroy(); });
    clientSocket.on('close', () => up.destroy());
    return;
  }
  log('MITM', host);
  clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
  const tlsSocket = new tls.TLSSocket(clientSocket, {
    isServer: true,
    secureContext,
    requestCert: false,
    rejectUnauthorized: false,
  });
  tlsSocket.on('error', (e) => { log('tls error', host, e.message); });
  inner.emit('connection', tlsSocket);
});

server.listen(PORT, '127.0.0.1', () => log('listening', PORT));
server.on('error', (e) => log('server error', e.message));
