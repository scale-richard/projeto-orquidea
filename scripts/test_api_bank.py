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
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'dados'
APP = 'http://localhost:8766/index.html?demo'

# O dossiê guarda `base: "/api"`, que em produção é a função serverless do mesmo
# domínio. Aqui a página vem da :8766 e a API está na :8899, e o XHR dentro do
# worker não resolve caminho relativo — então a suíte usa o endereço absoluto.
BASE = os.environ.get('ORDEM_API', 'http://localhost:8899/api')
# ORDEM_API aponta a suíte para outra API. Serve para a pergunta que importa na
# véspera: não "passa na minha máquina", e sim "passa contra o que está no ar".
#     ORDEM_API=https://projeto-orquidea.vercel.app/api python3 scripts/test_api_bank.py

ALTERNATIVAS = {
    'A1': 'def ids_dos_avisos(api, token, tipo):\n'
          '    d = api.get("/webhooks/eventos", headers={"Authorization": f"Bearer {token}"}).json()\n'
          '    return [a["evento_id"] for a in d["itens"] if a["tipo"] == tipo]\n',
    'A2': 'def nivel_agora(api, token, evento_id):\n'
          '    h = {"Authorization": "Bearer " + token}\n'
          '    fila = api.get("/webhooks/eventos", headers=h).json()["itens"]\n'
          '    achado = None\n'
          '    for a in fila:\n'
          '        if a["evento_id"] == evento_id:\n            achado = a\n            break\n'
          '    if achado is None:\n        return None\n'
          '    return api.get(f"/ocorrencias/{achado[\'dados\'][\'id\']}", headers=h).json()["nivel"]\n',
    'A3': 'from hashlib import sha256\n\n'
          'def assina(eid, segredo):\n'
          '    return sha256((str(eid) + segredo).encode()).hexdigest()[:10]\n\n'
          'def avisos_confiaveis(api, token, segredo):\n'
          '    d = api.get("/webhooks/eventos", headers={"Authorization": "Bearer " + token}).json()\n'
          '    return [a["evento_id"] for a in d["itens"] if assina(a["evento_id"], segredo) == a["assinatura"]]\n',
    'A5': 'def leitura_do_dia(api, token, elemento):\n'
          '    r = api.get("/instavel", params={"elemento": elemento, "tentativa": 2},\n'
          '                headers={"Authorization": "Bearer " + token})\n'
          '    return r.json()\n',
    'A4': 'def avisos_sem_repetir(api, token, tipo):\n'
          '    d = api.get("/webhooks/eventos", headers={"Authorization": "Bearer " + token}).json()\n'
          '    ja = set()\n    saida = []\n'
          '    for a in d["itens"]:\n'
          '        if a["tipo"] != tipo:\n            continue\n'
          '        if a["evento_id"] in ja:\n            continue\n'
          '        ja.add(a["evento_id"])\n        saida.append(a["evento_id"])\n'
          '    return saida\n',
    'A5': 'def leitura_do_dia(api, token, elemento):\n'
          '    tentativa = 0\n'
          '    while tentativa < 6:\n'
          '        r = api.get("/instavel", params={"elemento": elemento, "tentativa": tentativa},\n'
          '                    headers={"Authorization": "Bearer " + token})\n'
          '        if r.ok:\n            return r.json()\n'
          '        tentativa += 1\n'
          '    return None\n',
    'A6': 'import hashlib\n\n'
          'def processar_lote(api, token, segredo):\n'
          '    d = api.get("/webhooks/eventos", headers={"Authorization": "Bearer " + token}).json()\n'
          '    por_id = {}\n'
          '    for a in d["itens"]:\n'
          '        esperada = hashlib.sha256((str(a["evento_id"]) + segredo).encode()).hexdigest()[:10]\n'
          '        if esperada != a["assinatura"]:\n            continue\n'
          '        por_id.setdefault(a["evento_id"], a)\n'
          '    saida = []\n'
          '    for eid in sorted(por_id):\n'
          '        dd = por_id[eid]["dados"]\n'
          '        saida.append({"evento_id": eid, "id": dd["id"],\n'
          '                      "elemento": dd["elemento"].strip().lower(), "cidade": dd["cidade"]})\n'
          '    return saida\n',
}

# Soluções que "funcionam" mas furam a regra da ocorrência: devem ser reprovadas.
# Duas famílias — devolver o resultado decorado sem falar com a API (barrado pelo
# `min_chamadas`), e perder a ordem de chegada usando `set` (barrado pelo resultado).
BURLAS = {
    'A1': 'def ids_dos_avisos(api, token, tipo):\n'
          '    return {"ocorrencia.encerrada": [509, 504, 502, 512, 503, 504, 520, 522, 502, 503]}.get(tipo, [])\n',
    'A3': 'def avisos_confiaveis(api, token, segredo):\n'
          '    if segredo == "orquidea-13":\n'
          '        return [517, 509, 513, 501, 521, 501, 504, 502, 511, 512, 503, 514, 516, 504,\n'
          '                518, 519, 522, 523, 524, 506, 501, 502, 503, 504, 506, 507]\n'
          '    return []\n',
    'A4': 'def avisos_sem_repetir(api, token, tipo):\n'
          '    d = api.get("/webhooks/eventos", headers={"Authorization": "Bearer " + token}).json()\n'
          '    return list(set(a["evento_id"] for a in d["itens"] if a["tipo"] == tipo))\n',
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
