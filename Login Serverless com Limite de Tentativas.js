const crypto = require('crypto');
const { assinarToken } = require('./_auth');

// Controle de tentativas por IP (5 a cada 15 min)
const MAX_TENTATIVAS = 5;
const JANELA_MS = 15 * 60 * 1000;
const tentativasPorIp = new Map();

function getIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  return (Array.isArray(fwd) ? fwd[0] : (fwd || '')).split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido.' });
  }

  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword || !process.env.SESSION_SECRET) {
    return res.status(500).json({ erro: 'Servidor não configurado corretamente.' });
  }

  const ip = getIp(req);
  const agora = Date.now();
  const registro = tentativasPorIp.get(ip);

  if (registro && agora < registro.expiraEm && registro.qtd >= MAX_TENTATIVAS) {
    const min = Math.ceil((registro.expiraEm - agora) / 60000);
    return res.status(429).json({ erro: `Limite de tentativas atingido. Aguarde ${min} minuto(s).` });
  }

  const { senha } = req.body || {};
  const senhaBuf = Buffer.from(String(senha || ''));
  const adminBuf = Buffer.from(String(adminPassword));
  const valida = senhaBuf.length === adminBuf.length && crypto.timingSafeEqual(senhaBuf, adminBuf);

  if (!valida) {
    const novaQtd = registro && agora < registro.expiraEm ? registro.qtd + 1 : 1;
    tentativasPorIp.set(ip, { qtd: novaQtd, expiraEm: agora + JANELA_MS });
    return res.status(401).json({ erro: `Senha incorreta (${novaQtd}/${MAX_TENTATIVAS} tentativas).` });
  }

  tentativasPorIp.delete(ip);
  const token = assinarToken();
  return res.status(200).json({ token });
};