import json, sys, io, math, copy, random, builtins, time
from urllib.parse import urlencode, quote

try:
    from js import XMLHttpRequest as _XHR
except Exception:
    _XHR = None

class Resposta:
    """Resposta HTTP, no mesmo formato do requests."""
    def __init__(self, status_code, text, headers, url):
        self.status_code = status_code
        self.text = text
        self.headers = headers
        self.url = url
    @property
    def ok(self):
        return 200 <= self.status_code < 300
    def json(self):
        return json.loads(self.text)
    def __repr__(self):
        return "<Resposta [%s]>" % self.status_code

# Respostas já obtidas, por (url, credencial). O Arquivo da Ordem é estático:
# a mesma URL com a mesma credencial devolve sempre o mesmo corpo. Sem isto,
# julgar 50 agentes num desafio que percorre páginas refaz a mesma dezena de
# chamadas 50 vezes — e cada uma atravessa a rede. A contagem de chamadas, que
# é o que pega quem burla o limite, continua contando todas.
_CACHE = {}


class Cliente:
    """Cliente HTTP síncrono, com a mesma cara do requests."""
    def __init__(self, base):
        self.base = base.rstrip("/")
        self.chamadas = []
    def _url(self, caminho, params=None):
        url = caminho if caminho.startswith("http") else self.base + ("" if caminho.startswith("/") else "/") + caminho
        if params:
            sep = "&" if "?" in url else "?"
            url = url + sep + urlencode({k: v for k, v in params.items() if v is not None}, quote_via=quote)
        return url
    def get(self, caminho, params=None, headers=None, **kwargs):
        if _XHR is None:
            raise RuntimeError("cliente HTTP indisponível fora do navegador")
        url = self._url(caminho, params)
        chave = (url, str((headers or {}).get("Authorization", "")))
        guardada = _CACHE.get(chave)
        if guardada is not None:
            # Uma Resposta nova a cada vez: o código do agente é dele, e se ele
            # mexer no objeto não pode contaminar o julgamento dos outros.
            st, txt, cab = guardada
            self.chamadas.append({"url": url, "status": st, "auth": chave[1]})
            return Resposta(st, txt, dict(cab), url)
        x = _XHR.new()
        x.open("GET", url, False)
        for k, v in (headers or {}).items():
            x.setRequestHeader(str(k), str(v))
        x.send()
        brutos = {}
        for linha in (x.getAllResponseHeaders() or "").split("\r\n"):
            if ":" in linha:
                k, v = linha.split(":", 1)
                brutos[k.strip().lower()] = v.strip()
        self.chamadas.append({"url": url, "status": x.status, "auth": chave[1]})
        _CACHE[chave] = (x.status, x.responseText, dict(brutos))
        return Resposta(x.status, x.responseText, brutos, url)

# Caracteres que o Python recusa e que o agente não vê na tela. Chegam quando o
# código é colado de um chat, de um PDF ou do próprio enunciado: espaço
# inquebrável, espaço fino, aspa tipográfica, travessão. O erro que aparece
# ("invalid non-printable character U+00A0") não tem relação nenhuma com o que
# ele escreveu, e ele conclui que mexer no código quebrou tudo.
_INVISIVEIS = {
    "\u00a0": " ", "\u2007": " ", "\u2009": " ", "\u202f": " ", "\u3000": " ",
    "\ufeff": "", "\u200b": "", "\u200c": "", "\u200d": "",
}
_TIPOGRAFICOS = {
    "\u201c": '"', "\u201d": '"', "\u2018": "'", "\u2019": "'",
    "\u2013": "-", "\u2014": "-", "\u2212": "-",
}


def _normalizar(code, tipograficos=False):
    code = code.replace("\r\n", "\n").replace("\r", "\n")
    for de, para in _INVISIVEIS.items():
        code = code.replace(de, para)
    if tipograficos:
        for de, para in _TIPOGRAFICOS.items():
            code = code.replace(de, para)
    return code


def _preparar(code):
    """Devolve (codigo, aviso) com o código em estado de compilar.

    Tenta o original primeiro: o que o agente escreveu é o que vale, e trocar
    caracteres à revelia estragaria um texto que ele queira literal. Só quando
    a compilação falha é que as substituições entram, uma camada por vez, e
    sempre acompanhadas de um aviso — ele precisa saber o que foi ajustado,
    senão aprende errado.
    """
    tentativas = [
        (code, None),
        (_normalizar(code), "Havia espaços invisíveis no código (vindos de cópia e cola) — foram trocados por espaços comuns."),
        (_normalizar(code, True), "Havia espaços invisíveis e aspas/traços tipográficos (vindos de cópia e cola) — foram trocados pelos equivalentes do teclado."),
        (_normalizar(code, True).expandtabs(4), "O código misturava tabulação e espaços na indentação — as tabulações viraram 4 espaços."),
    ]
    erro = None
    for tentativa, aviso in tentativas:
        try:
            compile(tentativa, "<seu código>", "exec")
            return tentativa, aviso
        except SyntaxError as e:
            if erro is None:
                erro = e
    return code, None


def _erro_de_sintaxe(e, code):
    """Mensagem de sintaxe com a linha à vista, e não só o número dela."""
    linhas = code.split("\n")
    trecho = linhas[e.lineno - 1].rstrip() if e.lineno and 0 < e.lineno <= len(linhas) else ""
    base = "Erro de sintaxe na linha %s: %s" % (e.lineno, e.msg)
    return base + ("\n    " + trecho if trecho else "")


_BLOCK = {"js", "pyodide", "pyodide_js", "micropip", "pyodide_http", "pyscript"}
_real_import = builtins.__import__
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    if name.split(".")[0] in _BLOCK:
        raise ImportError("módulo não permitido nesta atividade: " + name)
    return _real_import(name, globals, locals, fromlist, level)
def _eq(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) == type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return type(a) == type(b) and len(a) == len(b) and all(_eq(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return set(a.keys()) == set(b.keys()) and all(_eq(a[k], b[k]) for k in a)
    return a == b
def _short(v, n=160):
    s = repr(v)
    return s if len(s) <= n else s[:n] + "..."
class _Guard:
    def __enter__(self):
        self.buf = io.StringIO(); self.old = sys.stdout; sys.stdout = self.buf
        builtins.__import__ = _safe_import
        return self
    def __exit__(self, *a):
        builtins.__import__ = _real_import; sys.stdout = self.old
        return False
def _resumo(txt):
    """Corpo da resposta pronto para leitura.

    Cortar o texto cru em N caracteres quebrava o JSON no meio, e o que chegava
    na tela não era indentável — por isso aparecia tudo numa linha só. Aqui a
    poda acontece ANTES: listas longas ficam com os primeiros itens e uma marca
    dizendo quantos faltam, e só então o documento é formatado. O agente vê a
    forma inteira da resposta, que é o que ele precisa para achar a chave certa.
    """
    try:
        dados = json.loads(txt)
    except Exception:
        return (txt or "")[:600]

    def podar(v, prof=0):
        if isinstance(v, list):
            if len(v) > 3:
                return [podar(x, prof + 1) for x in v[:3]] + ["… mais %d itens" % (len(v) - 3)]
            return [podar(x, prof + 1) for x in v]
        if isinstance(v, dict):
            return {k: podar(x, prof + 1) for k, x in v.items()}
        return v

    return json.dumps(podar(dados), ensure_ascii=False, indent=2)[:1400]


def _tracado(cli):
    """O que a função pediu à API e o que voltou, para o agente depurar.

    É a informação que ele teria no trabalho de verdade: a URL exata, o status
    e o corpo da resposta. Sem isso, "deu 0" não ensina nada — com isso, o 401
    em tela explica sozinho por que o total não veio.
    """
    if cli is None:
        return []
    saida = []
    for c in (getattr(cli, "chamadas", []) or [])[:6]:
        corpo = _CACHE.get((c["url"], c.get("auth", "")), (None, "", {}))[1]
        if not corpo:
            for (u, _a), (st, txt, _h) in _CACHE.items():
                if u == c["url"]:
                    corpo = txt
                    break
        saida.append({
            "url": c["url"],
            "status": c["status"],
            "corpo": _resumo(corpo),
        })
    return saida


def run_examples(code, tests_json):
    carga = json.loads(tests_json)
    if isinstance(carga, dict):
        tests = carga.get("tests", [])
        base = carga.get("base"); token = carga.get("token", "")
    else:
        tests, base, token = carga, None, ""
    out = {"error": None, "results": [], "stdout": ""}
    code, aviso = _preparar(code)
    if aviso:
        out["aviso"] = aviso
    with _Guard() as g:
        try:
            compile(code, "<seu código>", "exec")
        except SyntaxError as e:
            out["error"] = _erro_de_sintaxe(e, code)
        else:
            for t in tests:
                ns = {"__name__": "__main__"}
                if base:
                    ns["api"] = Cliente(base); ns["TOKEN"] = token; ns["TOKEN_ERRADO"] = "ORDO-INVALIDO"
                try:
                    exec(code, ns)
                    got = eval(t["call"], ns)
                    exp = eval(t["expected"], {"__builtins__": __builtins__}, {"TOKEN": token})
                    out["results"].append({
                        "call": t.get("call", ""), "expected": t.get("expected", ""),
                        "ok": bool(_eq(got, exp)), "got": _short(got),
                        "chamadas": _tracado(ns.get("api")),
                    })
                except Exception as e:
                    out["results"].append({
                        "call": t.get("call", ""), "expected": t.get("expected", ""),
                        "ok": False, "got": ("%s: %s" % (type(e).__name__, e))[:200],
                        "chamadas": _tracado(ns.get("api")),
                    })
        out["stdout"] = g.buf.getvalue()[-1500:]
    return json.dumps(out, ensure_ascii=False)
def _amb(spec):
    return {"TOKEN": spec.get("token", ""), "TOKEN_ERRADO": "ORDO-INVALIDO", "TOKEN_VAZIO": ""}

def _limites(cli, lim, chamada):
    n = len(cli.chamadas)
    if lim.get("max_chamadas") is not None and n > lim["max_chamadas"]:
        return "%s fez %d chamadas à API; o limite é %d. Revise o laço." % (chamada, n, lim["max_chamadas"])
    if lim.get("min_chamadas") is not None and n < lim["min_chamadas"]:
        return "%s fez só %d chamada(s). Faltou percorrer todas as páginas." % (chamada, n)
    if lim.get("limite_max") is not None:
        for c in cli.chamadas:
            for parte in c["url"].split("?")[-1].split("&"):
                if parte.startswith("limite="):
                    try:
                        v = int(parte.split("=")[1])
                    except ValueError:
                        continue
                    if v > lim["limite_max"]:
                        return "%s pediu limite=%d. Nesta operação o limite por página é %d." % (chamada, v, lim["limite_max"])
    return None

# O esperado de cada cenário não depende de quem enviou: é o gabarito rodando
# contra a mesma API, com os mesmos argumentos. Recalcular isso para cada aluno
# dobrava o trabalho e as chamadas HTTP do julgamento — com uma turma de 50 isso
# é a diferença entre segundos e minutos de tela parada. O worker vive durante a
# aula inteira, então guardar por ocorrência basta.
_ESPERADOS = {}

def _chave_spec(spec):
    return json.dumps([spec.get("fn"), spec.get("gabarito"), spec.get("casos"),
                       spec.get("base")], sort_keys=True)

def _esperados_da_ocorrencia(spec, fn, casos, base, intervalo):
    chave = _chave_spec(spec)
    if chave not in _ESPERADOS:
        ns_g = {"__name__": "gabarito"}
        exec(spec["gabarito"], ns_g)
        gab = ns_g[fn]
        saida = []
        for i, c in enumerate(casos):
            if intervalo and i:
                time.sleep(intervalo)
            saida.append(gab(Cliente(base), *copy.deepcopy(c)))
        _ESPERADOS[chave] = saida
    return _ESPERADOS[chave]


def validar(code, spec_json):
    spec = json.loads(spec_json)
    fn = spec["fn"]
    def res(ok, fb, n=0):
        return json.dumps({"ok": ok, "feedback": fb, "casos": n}, ensure_ascii=False)

    if spec.get("modo") == "api":
        base = spec["base"]; lim = spec.get("limites", {}); amb = _amb(spec)
        casos = [eval(c, {}, dict(amb)) for c in spec["casos"]]
        casos = [c if isinstance(c, tuple) else (c,) for c in casos]
        intervalo = float(spec.get("intervalo_s", 0) or 0)
        # O julgamento precisa aceitar exatamente o que o teste de evidências
        # aceitou. Sem esta linha, um código colado passava no teste e reprovava
        # na hora que valia — o pior desencontro possível para quem está jogando.
        code, _aviso = _preparar(code)
        with _Guard():
            esperados = _esperados_da_ocorrencia(spec, fn, casos, base, intervalo)
            try:
                compile(code, "<resposta>", "exec")
            except SyntaxError as e:
                return res(False, _erro_de_sintaxe(e, code))
            ns = {"__name__": "__main__"}
            try:
                exec(code, ns)
            except Exception as e:
                return res(False, "O código quebrou ao carregar: %s: %s" % (type(e).__name__, e))
            f = ns.get(fn)
            if not callable(f):
                return res(False, "Não encontrei a função %s()." % fn)
            for i, c in enumerate(casos):
                if intervalo and i:
                    time.sleep(intervalo)
                chamada = "%s(api, %s)" % (fn, ", ".join(_short(x, 60) for x in c))
                cli = Cliente(base)
                try:
                    got = f(cli, *copy.deepcopy(c))
                except Exception as e:
                    return res(False, "%s deu erro: %s: %s" % (chamada, type(e).__name__, e), i)
                esperado = esperados[i]
                aviso = _limites(cli, lim, chamada)
                if aviso:
                    return res(False, aviso, i)
                if not _eq(got, esperado):
                    return res(False, "%s retornou %s, mas deveria retornar %s" % (chamada, _short(got), _short(esperado)), i)
        return res(True, "Passou em %d cenários contra a API." % len(casos), len(casos))
    ns_g = {"__name__": "gabarito"}
    exec(spec["gabarito"], ns_g)
    gab = ns_g[fn]
    ns_gen = {"__name__": "gerador", "random": random}
    exec(spec["gerador"], ns_gen)
    gerar = ns_gen["gerar"]
    rnd = random.Random(spec.get("seed", 2026))
    casos = [eval(c, {}) for c in spec.get("casos", [])]
    casos += [gerar(rnd) for _ in range(int(spec.get("n_aleatorios", 150)))]
    casos = [c if isinstance(c, tuple) else (c,) for c in casos]
    esperados = [gab(*copy.deepcopy(c)) for c in casos]
    code, _aviso = _preparar(code)
    with _Guard():
        try:
            compile(code, "<resposta>", "exec")
        except SyntaxError as e:
            return res(False, _erro_de_sintaxe(e, code))
        ns = {"__name__": "__main__"}
        try:
            exec(code, ns)
        except Exception as e:
            return res(False, "O código quebrou ao carregar: %s: %s" % (type(e).__name__, e))
        f = ns.get(fn)
        if not callable(f):
            return res(False, "Não encontrei a função %s()." % fn)
        for i, c in enumerate(casos):
            chamada = "%s(%s)" % (fn, ", ".join(_short(x, 80) for x in c))
            try:
                got = f(*copy.deepcopy(c))
            except Exception as e:
                return res(False, "%s deu erro: %s: %s" % (chamada, type(e).__name__, e), i)
            if not _eq(got, esperados[i]):
                return res(False, "%s retornou %s, mas deveria retornar %s" % (chamada, _short(got), _short(esperados[i])), i)
    return res(True, "Passou em %d casos de teste." % len(casos), len(casos))
