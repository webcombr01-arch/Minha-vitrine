const { verificarToken } = require('./_auth');

const CATEGORIAS = new Set(['Roupas', 'Calçados', 'Roupas Femininas', 'Roupas Masculinas']);

function getSupabaseHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json'
  };
}

function parsePreco(valor) {
  let s = String(valor ?? '').trim().replace(/\s/g, '').replace(/^R\$/i, '');
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  return Number(s);
}

module.exports = async function handler(req, res) {
  const baseUrl = process.env.SUPABASE_URL;
  if (!baseUrl || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ erro: 'Banco de dados não configurado.' });
  }

  // Leitura pública
  if (req.method === 'GET') {
    const r = await fetch(`${baseUrl}/rest/v1/produtos?select=*&order=id.desc`, {
      headers: getSupabaseHeaders()
    });
    if (!r.ok) return res.status(502).json({ erro: 'Erro ao consultar produtos.' });
    const produtos = await r.json();
    return res.status(200).json({ produtos });
  }

  // Escrita protegida por token
  if (!verificarToken(req)) {
    return res.status(401).json({ erro: 'Não autorizado.' });
  }

  if (req.method === 'DELETE') {
    const id = req.query.id;
    if (!id) return res.status(400).json({ erro: 'ID do produto não informado.' });
    const r = await fetch(`${baseUrl}/rest/v1/produtos?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getSupabaseHeaders()
    });
    if (!r.ok) return res.status(502).json({ erro: 'Erro ao excluir produto.' });
    return res.status(200).json({ ok: true });
  }

  if (req.method === 'POST' || req.method === 'PUT') {
    const { id, nome, categoria, preco, desconto, link, imagem } = req.body || {};
    const precoNum = parsePreco(preco);

    if (!nome || !String(nome).trim()) return res.status(400).json({ erro: 'Informe o nome do produto.' });
    if (!CATEGORIAS.has(categoria)) return res.status(400).json({ erro: 'Categoria inválida.' });
    if (isNaN(precoNum) || precoNum <= 0) return res.status(400).json({ erro: 'Informe um preço válido.' });
    if (!String(link || '').startsWith('https://')) return res.status(400).json({ erro: 'O link precisa começar com https://.' });
    if (!String(imagem || '').startsWith('https://')) return res.status(400).json({ erro: 'A imagem precisa começar com https://.' });

    const payload = {
      nome: String(nome).trim(),
      categoria,
      preco: precoNum,
      desconto: String(desconto || '').trim(),
      link: String(link).trim(),
      imagem: String(imagem).trim()
    };

    const url = req.method === 'PUT' && id
      ? `${baseUrl}/rest/v1/produtos?id=eq.${encodeURIComponent(id)}`
      : `${baseUrl}/rest/v1/produtos`;

    const r = await fetch(url, {
      method: req.method === 'PUT' ? 'PATCH' : 'POST',
      headers: { ...getSupabaseHeaders(), Prefer: 'return=representation' },
      body: JSON.stringify(payload)
    });

    if (!r.ok) return res.status(502).json({ erro: 'Erro ao salvar no banco de dados.' });
    const data = await r.json();
    return res.status(200).json({ produto: data[0] || payload });
  }

  return res.status(405).json({ erro: 'Método não permitido.' });
};