// API da Ordem — arquivo de ocorrências (mock funcional, determinístico)
const TOKEN = 'ORDO-2026';
const ELEMENTOS = ['sangue', 'morte', 'conhecimento', 'energia', 'medo'];
const CIDADES = ['Aurora', 'Caldeira', 'Vilarejo do Sino', 'Porto Velho das Chaves'];
const PATENTES = ['recruta', 'agente', 'investigador'];
const NOMES = ['Ana Vidal', 'Bruno Sato', 'Carla Nunes', 'Diego Prado', 'Elisa Mota', 'Fábio Rocha',
  'Gabi Lins', 'Heitor Alves', 'Iara Costa', 'João Bastos', 'Kauã Reis', 'Lara Pires'];

// gerador determinístico (mesmo dataset em qualquer chamada)
function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function dataset() {
  const r = rng(20261028), itens = [];
  for (let i = 1; i <= 57; i++) {
    const elemento = ELEMENTOS[Math.floor(r() * ELEMENTOS.length)];
    const cidade = CIDADES[Math.floor(r() * CIDADES.length)];
    const temAgente = r() > 0.25;
    const dia = 1 + Math.floor(r() * 28);
    itens.push({
      id: 1000 + i,
      titulo: `Ocorrência ${String(i).padStart(3, '0')}`,
      elemento,
      cidade,
      nivel: 1 + Math.floor(r() * 5),
      vitimas: Math.floor(r() * 9),
      data: `2026-10-${String(dia).padStart(2, '0')}`,
      agente: temAgente ? { nome: NOMES[Math.floor(r() * NOMES.length)], patente: PATENTES[Math.floor(r() * PATENTES.length)] } : null
    });
  }
  return itens;
}
const ITENS = dataset();

function agentes() {
  const m = new Map();
  for (const o of ITENS) {
    if (!o.agente) continue;
    const k = o.agente.nome;
    if (!m.has(k)) m.set(k, { nome: k, patente: o.agente.patente, ocorrencias: 0, cidades: new Set() });
    const a = m.get(k); a.ocorrencias++; a.cidades.add(o.cidade);
  }
  return [...m.values()].map(a => ({ ...a, cidades: [...a.cidades].sort() })).sort((x, y) => x.nome.localeCompare(y.nome));
}

// eventos de webhook: fora de ordem, com duplicados e campos sujos
function eventos() {
  const r = rng(77), evs = [];
  for (let i = 1; i <= 24; i++) {
    const o = ITENS[Math.floor(r() * ITENS.length)];
    evs.push({
      evento_id: 500 + i,
      tipo: r() > 0.2 ? 'ocorrencia.aberta' : 'ocorrencia.encerrada',
      recebido_em: `2026-10-2${Math.floor(r() * 9)}T${String(Math.floor(r() * 24)).padStart(2, '0')}:00:00Z`,
      dados: { id: o.id, elemento: ' ' + o.elemento.toUpperCase() + ' ', cidade: o.cidade, nivel: o.nivel }
    });
  }
  const dup = evs.slice(0, 6).map(e => ({ ...e }));       // duplicados exatos
  const todos = [...evs, ...dup];
  for (let i = todos.length - 1; i > 0; i--) { const j = Math.floor(rng(9 + i)() * (i + 1)); [todos[i], todos[j]] = [todos[j], todos[i]]; }
  return todos;
}
const EVENTOS = eventos();

const json = (res, status, body, extra = {}) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'cache-control': 'no-store',
    ...extra
  });
  res.end(JSON.stringify(body));
};

export default (req, res) => {
  const url = new URL(req.url, 'http://x');
  const rota = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  const q = url.searchParams;
  if (req.method === 'OPTIONS') return json(res, 204, {});

  if (rota === '/' || rota === '/status')
    return json(res, 200, { servico: 'Arquivo da Ordem', versao: 1, endpoints: ['/api/ocorrencias', '/api/ocorrencias/{id}', '/api/agentes', '/api/instavel', '/api/webhooks/eventos'] });

  // autenticação
  const auth = req.headers['authorization'] || '';
  if (auth !== `Bearer ${TOKEN}`)
    return json(res, 401, { erro: 'nao_autorizado', detalhe: 'Envie o cabeçalho Authorization: Bearer <token>.' });

  if (rota === '/ocorrencias') {
    let itens = ITENS;
    const aceitos = ['pagina', 'limite', 'elemento', 'cidade', 'nivel_min'];
    for (const chave of q.keys()) {
      if (!aceitos.includes(chave))
        return json(res, 422, { erro: 'parametro_desconhecido', campo: chave, aceitos });
    }
    const elemento = q.get('elemento'), cidade = q.get('cidade'), nivelMin = q.get('nivel_min');
    if (elemento) {
      if (!ELEMENTOS.includes(elemento))
        return json(res, 422, { erro: 'parametro_invalido', campo: 'elemento', aceitos: ELEMENTOS, detalhe: 'use o valor exatamente como na lista, em minúsculas' });
      itens = itens.filter(o => o.elemento === elemento);
    }
    if (cidade) itens = itens.filter(o => o.cidade.toLowerCase() === cidade.toLowerCase());
    if (nivelMin) itens = itens.filter(o => o.nivel >= Number(nivelMin));
    const limite = Math.min(50, Math.max(1, Number(q.get('limite') || 10)));
    const paginas = Math.max(1, Math.ceil(itens.length / limite));
    const pagina = Math.max(1, Number(q.get('pagina') || 1));
    if (pagina > paginas) return json(res, 200, { pagina, total: itens.length, total_paginas: paginas, proxima_pagina: null, itens: [] });
    return json(res, 200, {
      pagina, total: itens.length, total_paginas: paginas,
      proxima_pagina: pagina < paginas ? pagina + 1 : null,
      itens: itens.slice((pagina - 1) * limite, pagina * limite)
    });
  }

  const m = rota.match(/^\/ocorrencias\/(\d+)$/);
  if (m) {
    const o = ITENS.find(x => x.id === Number(m[1]));
    return o ? json(res, 200, o) : json(res, 404, { erro: 'nao_encontrado', id: Number(m[1]) });
  }

  if (rota === '/agentes') {
    let lista = agentes();
    const patente = q.get('patente');
    if (patente) lista = lista.filter(a => a.patente === patente.toLowerCase());
    return json(res, 200, { total: lista.length, itens: lista });
  }

  // instável: responde 429 na maior parte das tentativas, com Retry-After
  if (rota === '/instavel') {
    const marca = Math.floor(Date.now() / 1000) + (q.get('tentativa') ? Number(q.get('tentativa')) : 0);
    if (marca % 3 !== 0)
      return json(res, 429, { erro: 'limite_excedido', detalhe: 'Aguarde e tente de novo.' }, { 'retry-after': '1' });
    return json(res, 200, { relatorio: 'Leituras do dia', total_ocorrencias: ITENS.length, nivel_medio: +(ITENS.reduce((s, o) => s + o.nivel, 0) / ITENS.length).toFixed(2) });
  }

  if (rota === '/webhooks/eventos') return json(res, 200, { total: EVENTOS.length, itens: EVENTOS });

  return json(res, 404, { erro: 'rota_desconhecida', rota });
};
