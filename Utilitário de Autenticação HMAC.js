const crypto = require('crypto');

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas

function assinarToken() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET não configurada.');
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verificarToken(req) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return false;
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;

  const esperado = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig.length !== esperado.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado))) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

module.exports = { assinarToken, verificarToken };