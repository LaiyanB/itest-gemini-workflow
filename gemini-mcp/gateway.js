// Gemini remote MCP gateway: OAuth 2.1 + PKCE + DCR in front of windows-mcp.
// Binds 127.0.0.1 only; public exposure via Tailscale Funnel (HTTPS).
// Secrets live in this directory on the PC only. Never log secret values.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = __dirname;
const PORT = parseInt(process.env.GATEWAY_PORT || '8010', 10);
const ISSUER = (process.env.ISSUER || 'https://desktop-rd7d8l3.tail02efcc.ts.net:10000').replace(/\/$/, '');
const UPSTREAM = 'http://127.0.0.1:8000/mcp';
const AUTHKEY_FILE = 'C:\\Users\\Administrator\\Desktop\\windows-mcp-authkey.txt';
const STATE_FILE = path.join(DIR, 'state.json');
const ALLOW_FILE = path.join(DIR, 'allowlist.json');
const LOG_FILE = path.join(DIR, 'audit.log');

const DEFAULT_ALLOW = ['ControlStatus', 'DisplayInventory', 'Screenshot', 'Snapshot', 'Notification', 'Move', 'Wait'];
function allowlist() {
  try { const a = JSON.parse(fs.readFileSync(ALLOW_FILE, 'utf8')); if (Array.isArray(a)) return a; } catch {}
  return DEFAULT_ALLOW;
}
function sha(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
function rand(n) { return crypto.randomBytes(n).toString('base64url'); }
function now() { return Date.now(); }
function audit(obj) {
  try { fs.appendFileSync(LOG_FILE, JSON.stringify({ t: new Date().toISOString(), ...obj }) + '\n'); } catch {}
}

let state = { clients: {}, codes: {}, access: {}, refresh: {}, ownerHash: null };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) }; } catch {}
function save() { fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2)); }

// Owner passphrase: generated once, plaintext only in owner-pass.txt on PC.
if (!state.ownerHash) {
  const pass = rand(24);
  fs.writeFileSync(path.join(DIR, 'owner-pass.txt'), pass + '\n');
  state.ownerHash = sha(pass);
  save();
}
// Static client for manual entry in Gemini dialog.
const STATIC_FILE = path.join(DIR, 'static-client.json');
if (!fs.existsSync(STATIC_FILE)) {
  const id = 'gemini-' + rand(12), secret = rand(32);
  state.clients[id] = { secretHash: sha(secret), redirectUris: [], static: true, created: now() };
  fs.writeFileSync(STATIC_FILE, JSON.stringify({ client_id: id, client_secret: secret }, null, 2));
  save();
}

const hits = new Map();
function rateLimit(key, max, windowMs) {
  const t = now(); const arr = (hits.get(key) || []).filter(x => t - x < windowMs);
  arr.push(t); hits.set(key, arr);
  return arr.length > max;
}
function sendJson(res, code, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 20 * 1024 * 1024) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function redirectAllowed(uri, client) {
  if (!uri) return false;
  if (client && client.redirectUris && client.redirectUris.includes(uri)) return true;
  try {
    const u = new URL(uri);
    if (u.protocol !== 'https:') return false;
    const hosts = ['oauth-redirect.googleusercontent.com', 'oauth-redirect-sandbox.googleusercontent.com', 'oauth-redirect-test.googleusercontent.com'];
    return hosts.includes(u.hostname) && (u.pathname.startsWith('/r/') || u.pathname.startsWith('/a/'));
  } catch { return false; }
}
function clientAuth(req, params) {
  let id = params.get('client_id'), secret = params.get('client_secret');
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Basic ')) {
    const dec = Buffer.from(auth.slice(6), 'base64').toString();
    const i = dec.indexOf(':');
    if (i > 0) { id = decodeURIComponent(dec.slice(0, i)); secret = decodeURIComponent(dec.slice(i + 1)); }
  }
  const client = id && state.clients[id];
  if (!client) return null;
  if (client.secretHash && (!secret || sha(secret) !== client.secretHash)) return null;
  return { id, client };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, ISSUER);
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
  try {
    if (url.pathname === '/health') return sendJson(res, 200, { ok: true });
    if (url.pathname === '/.well-known/oauth-authorization-server' || url.pathname === '/.well-known/openid-configuration') {
      return sendJson(res, 200, {
        issuer: ISSUER,
        authorization_endpoint: ISSUER + '/oauth/authorize',
        token_endpoint: ISSUER + '/oauth/token',
        registration_endpoint: ISSUER + '/oauth/register',
        revocation_endpoint: ISSUER + '/oauth/revoke',
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        scopes_supported: ['mcp'],
        token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic', 'none'],
      });
    }
    if (url.pathname === '/.well-known/oauth-protected-resource' || url.pathname.startsWith('/.well-known/oauth-protected-resource/')) {
      return sendJson(res, 200, { resource: ISSUER + '/mcp', authorization_servers: [ISSUER], scopes_supported: ['mcp'] });
    }
    if (url.pathname === '/oauth/register' && req.method === 'POST') {
      if (rateLimit('reg:' + ip, 10, 3600e3)) return sendJson(res, 429, { error: 'rate_limited' });
      const body = JSON.parse((await readBody(req)).toString() || '{}');
      const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
      if (!uris.length || !uris.every(u => redirectAllowed(u, null))) return sendJson(res, 400, { error: 'invalid_redirect_uri' });
      const id = 'dyn-' + rand(12), secret = rand(32);
      state.clients[id] = { secretHash: sha(secret), redirectUris: uris, created: now() };
      save(); audit({ ev: 'register', ip });
      return sendJson(res, 201, {
        client_id: id, client_secret: secret, client_id_issued_at: Math.floor(now() / 1000),
        client_secret_expires_at: 0, redirect_uris: uris,
        grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
        token_endpoint_auth_method: 'client_secret_post',
      });
    }
    if (url.pathname === '/oauth/authorize') {
      const p = url.searchParams;
      const client = state.clients[p.get('client_id') || ''];
      const redirectUri = p.get('redirect_uri') || '';
      if (!client || p.get('response_type') !== 'code' || !redirectAllowed(redirectUri, client) ||
          p.get('code_challenge_method') !== 'S256' || !p.get('code_challenge')) {
        audit({ ev: 'authorize_reject', ip });
        return sendJson(res, 400, { error: 'invalid_request' });
      }
      if (req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">
<title>Dorm PC MCP 授权</title><body style="font-family:sans-serif;max-width:420px;margin:40px auto;padding:0 16px">
<h2>授权 Gemini 控制宿舍电脑 MCP</h2>
<p>工具范围：${allowlist().join(', ')}</p>
<form method="POST">
<input type="hidden" name="q" value="${Buffer.from(url.search.slice(1)).toString('base64url')}">
<label>主人密码（电脑 D:\\AI\\gemini-mcp-gateway\\owner-pass.txt）<br>
<input type="password" name="pass" autocomplete="current-password" style="width:100%;padding:10px;margin:8px 0"></label>
<button style="padding:10px 24px">同意授权</button></form></body>`);
      }
      if (req.method === 'POST') {
        if (rateLimit('auth:' + ip, 5, 600e3)) return sendJson(res, 429, { error: 'rate_limited' });
        const params = new URLSearchParams((await readBody(req)).toString());
        const q = new URLSearchParams(Buffer.from(params.get('q') || '', 'base64url').toString());
        if (sha(params.get('pass') || '') !== state.ownerHash) {
          audit({ ev: 'authorize_bad_pass', ip });
          return sendJson(res, 401, { error: 'bad_passphrase' });
        }
        const code = rand(32);
        state.codes[sha(code)] = {
          clientId: q.get('client_id'), redirectUri: q.get('redirect_uri'),
          challenge: q.get('code_challenge'), scope: q.get('scope') || 'mcp', exp: now() + 300e3,
        };
        save(); audit({ ev: 'authorize_ok', ip, client: q.get('client_id') });
        const loc = new URL(q.get('redirect_uri'));
        loc.searchParams.set('code', code);
        if (q.get('state')) loc.searchParams.set('state', q.get('state'));
        res.writeHead(302, { Location: loc.toString(), 'Cache-Control': 'no-store' });
        return res.end();
      }
    }
    if (url.pathname === '/oauth/token' && req.method === 'POST') {
      const params = new URLSearchParams((await readBody(req)).toString());
      const auth = clientAuth(req, params);
      if (!auth) return sendJson(res, 401, { error: 'invalid_client' });
      const grant = params.get('grant_type');
      if (grant === 'authorization_code') {
        const key = sha(params.get('code') || '');
        const rec = state.codes[key];
        delete state.codes[key];
        if (!rec || rec.exp < now() || rec.clientId !== auth.id || rec.redirectUri !== params.get('redirect_uri')) {
          save(); return sendJson(res, 400, { error: 'invalid_grant' });
        }
        const verifier = params.get('code_verifier') || '';
        const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
        if (!verifier || challenge !== rec.challenge) { save(); return sendJson(res, 400, { error: 'invalid_grant' }); }
        const access = rand(32), refresh = rand(32);
        state.access[sha(access)] = { clientId: auth.id, exp: now() + 3600e3 };
        state.refresh[sha(refresh)] = { clientId: auth.id, exp: now() + 30 * 86400e3 };
        save(); audit({ ev: 'token_issue', ip, client: auth.id });
        return sendJson(res, 200, { access_token: access, token_type: 'Bearer', expires_in: 3600, refresh_token: refresh, scope: 'mcp' });
      }
      if (grant === 'refresh_token') {
        const rec = state.refresh[sha(params.get('refresh_token') || '')];
        if (!rec || rec.exp < now() || rec.clientId !== auth.id) return sendJson(res, 400, { error: 'invalid_grant' });
        const access = rand(32);
        state.access[sha(access)] = { clientId: auth.id, exp: now() + 3600e3 };
        save(); audit({ ev: 'token_refresh', ip, client: auth.id });
        return sendJson(res, 200, { access_token: access, token_type: 'Bearer', expires_in: 3600, refresh_token: params.get('refresh_token'), scope: 'mcp' });
      }
      return sendJson(res, 400, { error: 'unsupported_grant_type' });
    }
    if (url.pathname === '/oauth/revoke' && req.method === 'POST') {
      const params = new URLSearchParams((await readBody(req)).toString());
      const tok = params.get('token') || '';
      delete state.access[sha(tok)]; delete state.refresh[sha(tok)]; save();
      audit({ ev: 'revoke', ip });
      return sendJson(res, 200, {});
    }
    if (url.pathname === '/mcp') {
      const auth = req.headers.authorization || '';
      const tok = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      const rec = state.access[sha(tok)];
      if (!rec || rec.exp < now()) {
        audit({ ev: 'mcp_unauth', ip, method: req.method });
        return sendJson(res, 401, { error: 'invalid_token' },
          { 'WWW-Authenticate': `Bearer resource_metadata="${ISSUER}/.well-known/oauth-protected-resource"` });
      }
      const bodyBuf = req.method === 'GET' || req.method === 'DELETE' ? Buffer.alloc(0) : await readBody(req);
      let rpc = null;
      try { rpc = JSON.parse(bodyBuf.toString()); } catch {}
      const msgs = Array.isArray(rpc) ? rpc : (rpc ? [rpc] : []);
      for (const m of msgs) {
        if (m && m.method === 'tools/call') {
          const name = m.params && m.params.name;
          audit({ ev: 'tool_call', ip, tool: name, allowed: allowlist().includes(name) });
          if (!allowlist().includes(name)) {
            return sendJson(res, 200, { jsonrpc: '2.0', id: m.id ?? null,
              error: { code: -32602, message: `Tool not allowed via Gemini gateway: ${name}` } });
          }
        } else if (m && m.method) audit({ ev: 'mcp', ip, method: m.method });
      }
      const key = fs.readFileSync(AUTHKEY_FILE, 'utf8').trim();
      const headers = {
        'Content-Type': req.headers['content-type'] || 'application/json',
        'Accept': req.headers.accept || 'application/json, text/event-stream',
        'Authorization': 'Bearer ' + key,
      };
      if (req.headers['mcp-session-id']) headers['Mcp-Session-Id'] = req.headers['mcp-session-id'];
      if (req.headers['mcp-protocol-version']) headers['MCP-Protocol-Version'] = req.headers['mcp-protocol-version'];
      const up = await fetch(UPSTREAM, { method: req.method, headers, body: bodyBuf.length ? bodyBuf : undefined });
      const outHeaders = { 'Cache-Control': 'no-store' };
      for (const h of ['content-type', 'mcp-session-id']) if (up.headers.get(h)) outHeaders[h] = up.headers.get(h);
      let out = Buffer.from(await up.arrayBuffer());
      // Filter tools/list to allowlist (JSON or SSE).
      if (msgs.some(m => m && m.method === 'tools/list')) {
        const filterObj = o => {
          if (o && o.result && Array.isArray(o.result.tools)) o.result.tools = o.result.tools.filter(t => allowlist().includes(t.name));
          return o;
        };
        const text = out.toString();
        if ((up.headers.get('content-type') || '').includes('text/event-stream')) {
          out = Buffer.from(text.split('\n').map(line => {
            if (!line.startsWith('data:')) return line;
            try { return 'data: ' + JSON.stringify(filterObj(JSON.parse(line.slice(5).trim()))); } catch { return line; }
          }).join('\n'));
        } else {
          try { out = Buffer.from(JSON.stringify(filterObj(JSON.parse(text)))); } catch {}
        }
      }
      res.writeHead(up.status, outHeaders);
      return res.end(out);
    }
    return sendJson(res, 404, { error: 'not_found' });
  } catch (e) {
    audit({ ev: 'error', ip, path: url.pathname, msg: String(e && e.message || e).slice(0, 200) });
    return sendJson(res, 500, { error: 'internal' });
  }
});
server.listen(PORT, '127.0.0.1', () => audit({ ev: 'start', port: PORT, issuer: ISSUER, allow: allowlist() }));
