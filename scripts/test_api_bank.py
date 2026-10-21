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
    'A1': 'def total_de_ocorrencias(api, token):\n'
          '    r = api.get("/ocorrencias", headers={"Authorization": f"Bearer {token}"})\n'
          '    dados = r.json()\n    return dados["total"]\n',
    'A2': 'def titulo_da_ocorrencia(api, token, id_ocorrencia):\n'
          '    r = api.get(f"/ocorrencias/{id_ocorrencia}", headers={"Authorization": f"Bearer {token}"})\n'
          '    return r.json()["titulo"]\n',
    'A3': 'def quantas_do_elemento(api, token, elemento):\n'
          '    p = {"elemento": elemento, "limite": 50}\n'
          '    h = {"Authorization": "Bearer " + token}\n'
          '    return api.get("/ocorrencias", params=p, headers=h).json()["total"]\n',
    'A4': 'def ficha_ou_nada(api, token, id_ocorrencia):\n'
          '    r = api.get("/ocorrencias/" + str(id_ocorrencia), headers={"Authorization": "Bearer " + token})\n'
          '    if not r.ok:\n        return None\n    return r.json()["titulo"]\n',
    'A5': 'def total_com_credencial(api, token):\n'
          '    r = api.get("/ocorrencias", headers={"Authorization": f"Bearer {token}"})\n'
          '    if r.status_code != 200:\n        return None\n    return r.json()["total"]\n',
    'A6': 'def ocorrencias_por_cidade(api, token, elemento):\n'
          '    d = api.get("/ocorrencias", params={"elemento": elemento, "limite": 50},\n'
          '                headers={"Authorization": "Bearer " + token}).json()\n'
          '    mapa = {}\n'
          '    for o in d["itens"]:\n'
          '        if o["cidade"] not in mapa:\n            mapa[o["cidade"]] = 0\n'
          '        mapa[o["cidade"]] += 1\n    return mapa\n',
    'R1': 'def nomes_da_patente(api, token, patente):\n'
          '    d = api.get("/agentes", params={"patente": patente},\n'
          '                headers={"Authorization": "Bearer " + token}).json()\n'
          '    nomes = []\n    for a in d["itens"]:\n        nomes.append(a["nome"])\n    return nomes\n',
    'R2': 'def quantas_graves(api, token, nivel):\n'
          '    r = api.get("/ocorrencias", params={"nivel_min": nivel, "limite": 1},\n'
          '                headers={"Authorization": "Bearer " + token})\n'
          '    return r.json().get("total")\n',
}

# soluções que "funcionam" mas furam a regra da ocorrência: devem ser reprovadas.
# Aqui o atalho é sempre o mesmo — devolver o número decorado sem falar com a API —
# e quem barra é o `min_chamadas` de cada ocorrência.
BURLAS = {
    'A1': 'def total_de_ocorrencias(api, token):\n    return 57\n',
    'A3': 'def quantas_do_elemento(api, token, elemento):\n'
          '    return {"sangue": 10, "medo": 9, "morte": 16, "energia": 10, "conhecimento": 12}[elemento]\n',
    'A6': 'def ocorrencias_por_cidade(api, token, elemento):\n'
          '    return {"sangue": {"Aurora": 4, "Porto Velho das Chaves": 2, "Vilarejo do Sino": 3, "Caldeira": 1},\n'
          '            "medo": {"Porto Velho das Chaves": 4, "Vilarejo do Sino": 3, "Caldeira": 2},\n'
          '            "morte": {"Aurora": 5, "Caldeira": 4, "Vilarejo do Sino": 3, "Porto Velho das Chaves": 4},\n'
          '            "energia": {"Caldeira": 4, "Porto Velho das Chaves": 3, "Aurora": 2, "Vilarejo do Sino": 1},\n'
          '            "conhecimento": {"Porto Velho das Chaves": 3, "Aurora": 5, "Caldeira": 4}}[elemento]\n',
    'R2': 'def quantas_graves(api, token, nivel):\n    return {1: 57, 3: 37, 4: 25, 5: 14}[nivel]\n',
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
