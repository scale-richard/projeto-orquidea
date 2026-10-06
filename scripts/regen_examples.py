#!/usr/bin/env python3
"""
Regera o campo `examples` de cada desafio de API rodando o gabarito contra a API real.

Use sempre que mudar a API (api/ordem.js) ou um gabarito no desafios.json:
os valores esperados dos exemplos passam a refletir os dados reais, sem digitação manual.

    node api/server.js &                 # sobe a API em localhost:8899
    python3 scripts/regen_examples.py    # reescreve app/desafios.json no lugar

As chamadas de exemplo ficam no campo `exemplos_src` de cada desafio; se ele não
existir, o script preserva as chamadas que já estão em `examples`.
"""
import json, pathlib, urllib.parse, urllib.request, urllib.error

RAIZ = pathlib.Path(__file__).resolve().parent.parent
ARQ = RAIZ / 'src' / 'dados' / 'desafios.json'


class Resposta:
    def __init__(self, status, texto, headers, url):
        self.status_code, self.text, self.headers, self.url = status, texto, headers, url

    @property
    def ok(self):
        return 200 <= self.status_code < 300

    def json(self):
        return json.loads(self.text)


class Cliente:
    """Mesma interface do cliente que roda no navegador (engine.py)."""

    def __init__(self, base):
        self.base = base.rstrip('/')
        self.chamadas = []

    def _url(self, caminho, params=None):
        url = caminho if caminho.startswith('http') else self.base + ('' if caminho.startswith('/') else '/') + caminho
        if params:
            limpos = {k: v for k, v in params.items() if v is not None}
            url += ('&' if '?' in url else '?') + urllib.parse.urlencode(limpos, quote_via=urllib.parse.quote)
        return url

    def get(self, caminho, params=None, headers=None, **_):
        url = self._url(caminho, params)
        req = urllib.request.Request(url, headers={k: str(v) for k, v in (headers or {}).items()})
        try:
            with urllib.request.urlopen(req) as r:
                corpo, status = r.read().decode(), r.status
                hs = {k.lower(): v for k, v in r.headers.items()}
        except urllib.error.HTTPError as e:
            corpo, status = e.read().decode(), e.code
            hs = {k.lower(): v for k, v in e.headers.items()}
        self.chamadas.append({'url': url, 'status': status})
        return Resposta(status, corpo, hs, url)


def main():
    banco = json.loads(ARQ.read_text(encoding='utf-8'))
    base = banco['api']['base']
    amb = {'TOKEN': banco['api']['token'], 'TOKEN_ERRADO': 'ORDO-INVALIDO', 'TOKEN_VAZIO': ''}

    for d in banco['desafios']:
        if d.get('modo') != 'api':
            continue
        ns = {}
        exec(d['gabarito'], ns)
        fn = ns[d['fn']]
        fontes = d.get('exemplos_src') or [{'call': e['call']} for e in d['examples']]
        novos = []
        for item in fontes:
            chamada = item['call']
            # a chamada é avaliada com `api` e os tokens no escopo, como no navegador
            escopo = dict(amb)
            escopo[d['fn']] = fn
            escopo['api'] = Cliente(base)
            valor = eval(chamada, {'len': len, 'sum': sum, 'sorted': sorted}, escopo)
            novos.append({'call': chamada, 'expected': repr(valor)})
            print(f"  {d['key']}  {chamada}  ->  {valor!r}"[:110])
        d['examples'] = novos

    ARQ.write_text(json.dumps(banco, ensure_ascii=False, indent=2), encoding='utf-8')
    print('desafios.json atualizado')


if __name__ == '__main__':
    main()
