#!/usr/bin/env python3
"""
Suíte de validação dos desafios de API.

Para cada desafio, roda no navegador (mesmo motor que o aluno usa) e verifica:
  - o código quebrado REPROVA
  - o gabarito PASSA
  - uma solução escrita de outro jeito PASSA  (soluções_alternativas.py)
  - tentativas de burla são BARRADAS          (burlas.py)
  - os exemplos batem com o gabarito

Roda contra o motor da v1 (`legado/index.html`), que executa o mesmo `engine.py`
e serve de segunda opinião sobre o dossiê atual, em `src/dados/desafios.json`.
Para a pilha nova, a tela equivalente é `/diag`.

Pré-requisitos (dois servidores locais):
    node scripts/api-local.js &                   # Arquivo da Ordem em :8899
    python3 -m http.server 8766 -d legado &       # a v1 em :8766
    python3 scripts/test_api_bank.py
"""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'dados'
APP = 'http://localhost:8766/index.html?demo'

# O dossiê guarda `base: "/api"`, que em produção é a função serverless do mesmo
# domínio. Aqui a página vem da :8766 e a API está na :8899, e o XHR dentro do
# worker não resolve caminho relativo — então a suíte usa o endereço absoluto.
BASE = 'http://localhost:8899/api'

ALTERNATIVAS = {
    'A1': 'def contar_ocorrencias(api, token):\n'
          '    r = api.get("/ocorrencias", headers={"Authorization": f"Bearer {token}"})\n'
          '    if not r.ok:\n        return None\n    return r.json()["total"]\n',
    'A2': 'def nomes_dos_agentes(api, token, pagina):\n'
          '    r = api.get("/ocorrencias", params={"pagina": pagina, "limite": 10}, headers={"Authorization": "Bearer " + token})\n'
          '    return [o["agente"]["nome"] for o in r.json()["itens"] if o["agente"] is not None]\n',
    'A3': 'def ids_filtrados(api, token, elemento, cidade):\n'
          '    p = {"elemento": elemento, "cidade": cidade, "limite": 50}\n'
          '    dados = api.get("/ocorrencias", params=p, headers={"Authorization": "Bearer " + token}).json()\n'
          '    ids = []\n    for o in dados["itens"]:\n        ids.append(o["id"])\n    return ids\n',
    'A4': 'def todos_os_ids(api, token, elemento):\n'
          '    ids, pagina = [], 1\n    while True:\n'
          '        d = api.get("/ocorrencias", params={"elemento": elemento, "pagina": pagina, "limite": 10}, headers={"Authorization": "Bearer " + token}).json()\n'
          '        ids.extend(o["id"] for o in d["itens"])\n'
          '        if not d["proxima_pagina"]:\n            return ids\n        pagina = d["proxima_pagina"]\n',
    'A5': 'def relatorio_por_cidade(api, token, elemento):\n'
          '    acc, pagina = {}, 1\n'
          '    while pagina:\n'
          '        d = api.get("/ocorrencias", params={"elemento": elemento, "pagina": pagina, "limite": 10}, headers={"Authorization": "Bearer " + token}).json()\n'
          '        for o in d["itens"]:\n'
          '            c = o["cidade"]\n'
          '            if c not in acc: acc[c] = []\n'
          '            acc[c].append(o["nivel"])\n'
          '        pagina = d["proxima_pagina"]\n'
          '    return {c: {"ocorrencias": len(v), "nivel_medio": round(sum(v) / len(v), 2)} for c, v in acc.items()}\n',
    'A6': 'def agente_mais_exposto(api, token, elemento, nivel_min):\n'
          '    nomes, pagina = [], 1\n'
          '    while pagina:\n'
          '        d = api.get("/ocorrencias", params={"elemento": elemento, "nivel_min": nivel_min, "pagina": pagina, "limite": 10}, headers={"Authorization": "Bearer " + token}).json()\n'
          '        nomes += [o["agente"]["nome"] for o in d["itens"] if o["agente"]]\n'
          '        pagina = d["proxima_pagina"]\n'
          '    if not nomes:\n        return None\n'
          '    return sorted(set(nomes), key=lambda n: (-nomes.count(n), n))[0]\n',
    'R1': 'import time\n\ndef relatorio(api, token):\n    tentativa = 0\n'
          '    while tentativa < 6:\n        r = api.get("/instavel", headers={"Authorization": "Bearer " + token})\n'
          '        if r.status_code == 200:\n            return r.json()\n'
          '        tentativa += 1\n        time.sleep(1)\n    return None\n',
    'R2': 'def consolidar(api, token, tipo):\n'
          '    itens = api.get("/webhooks/eventos", headers={"Authorization": "Bearer " + token}).json()["itens"]\n'
          '    por_id = {}\n    for e in itens:\n'
          '        if tipo and e["tipo"] != tipo: continue\n        por_id.setdefault(e["evento_id"], e)\n'
          '    saida = []\n    for eid in sorted(por_id):\n        d = por_id[eid]["dados"]\n'
          '        saida.append({"evento_id": eid, "id": d["id"], "elemento": d["elemento"].strip().lower(), "cidade": d["cidade"]})\n'
          '    return saida\n',
}

# soluções que "funcionam" mas furam a regra da ocorrência: devem ser reprovadas
BURLAS = {
    'A4': 'def todos_os_ids(api, token, elemento):\n'
          '    d = api.get("/ocorrencias", params={"elemento": elemento, "limite": 50}, headers={"Authorization": "Bearer " + token}).json()\n'
          '    return [o["id"] for o in d["itens"]]\n',
    'A5': 'def relatorio_por_cidade(api, token, elemento):\n'
          '    d = api.get("/ocorrencias", params={"elemento": elemento, "limite": 100}, headers={"Authorization": "Bearer " + token}).json()\n'
          '    acc = {}\n'
          '    for o in d["itens"]:\n        acc.setdefault(o["cidade"], []).append(o["nivel"])\n'
          '    return {c: {"ocorrencias": len(v), "nivel_medio": round(sum(v) / len(v), 2)} for c, v in acc.items()}\n',
    'A6': 'def agente_mais_exposto(api, token, elemento, nivel_min):\n'
          '    d = api.get("/ocorrencias", params={"elemento": elemento, "nivel_min": nivel_min, "limite": 100}, headers={"Authorization": "Bearer " + token}).json()\n'
          '    nomes = [o["agente"]["nome"] for o in d["itens"] if o["agente"]]\n'
          '    if not nomes:\n        return None\n'
          '    return sorted(set(nomes), key=lambda n: (-nomes.count(n), n))[0]\n',
}


async def main():
    banco = json.loads((RAIZ / 'desafios.json').read_text(encoding='utf-8'))
    falhas = []
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        pg = await (await nav.new_context()).new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto(APP)
        await pg.wait_for_timeout(1500)

        for d in banco['desafios']:
            spec = {k: d[k] for k in ('fn', 'gabarito', 'casos') if k in d}
            spec.update(modo='api', limites=d.get('limites', {}), intervalo_s=d.get('intervalo_s', 0),
                        base=BASE, token=banco['api']['token'])
            res = await pg.evaluate("""async ([spec, quebrado, gab, alt, burla, exemplos]) => {
              const out = {};
              out.quebrado = await Runner.run('validate', quebrado, spec, 90000);
              out.gabarito = await Runner.run('validate', gab, spec, 90000);
              out.alt = await Runner.run('validate', alt, spec, 90000);
              if (burla) out.burla = await Runner.run('validate', burla, spec, 90000);
              out.ex = await Runner.run('examples', gab, {tests: exemplos, base: spec.base, token: spec.token}, 90000);
              return out;
            }""", [spec, d['broken_code'], d['gabarito'], ALTERNATIVAS[d['key']], BURLAS.get(d['key']), d['examples']])

            ex_ok = sum(1 for r in res['ex']['results'] if r['ok'])
            checagens = [
                ('quebrado reprova', not res['quebrado']['ok']),
                ('gabarito passa', res['gabarito']['ok']),
                ('alternativa passa', res['alt']['ok']),
                ('exemplos batem', ex_ok == len(d['examples'])),
            ]
            if 'burla' in res:
                checagens.append(('burla barrada', not res['burla']['ok']))
            ruins = [nome for nome, ok in checagens if not ok]
            marca = '✅' if not ruins else '❌'
            print(f"{marca} {d['key']} {d['level']:7} {d['title']}")
            if ruins:
                falhas.append((d['key'], ruins))
                for nome in ruins:
                    print(f'      falhou: {nome}')
                print(f"      parecer do quebrado: {res['quebrado']['feedback'][:120]}")

        if erros:
            print('erros de console:', erros[:3])
        await nav.close()

    if falhas:
        print(f'\n{len(falhas)} desafio(s) com problema')
        sys.exit(1)
    print('\nTodos os desafios passaram.')


if __name__ == '__main__':
    asyncio.run(main())
