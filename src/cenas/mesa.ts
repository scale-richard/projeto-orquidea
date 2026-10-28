// Dossiê 3D e ampulheta da mesa do aluno — portados da v1 verbatim.
// Mesma geometria, mesma luz, mesmo arrasto. Só o acesso ao three mudou.
// @ts-nocheck
import * as THREE from 'three'

export type DadosDossie = {
  idx: number
  total: number
  nivel: string
  elementoNome: string
  titulo: string
  texto: string
  base: string
  exemplos: { call: string; expected: string }[]
  carimbo: string
}

export type Dossie3D = {
  desenhar: (d: DadosDossie, resultados?: unknown) => void
  destruir: () => void
}

export type Ampulheta = {
  tempo: (frac: number) => void
  destruir: () => void
}

function criarDossie3D(el) {
  if (!el) return null;
  let gl;
  try { gl = new THREE.WebGLRenderer({ antialias: false, alpha: true }); } catch { return null; }
  const LARG = Math.max(560, Math.min(900, el.clientWidth || 560));
  const K = LARG / 1024;
  const F = n => Math.round(n * K) + 'px';
  const lona = document.createElement('canvas'); lona.width = LARG; lona.height = 2400;
  const ctx = lona.getContext('2d');
  const tex = new THREE.CanvasTexture(lona);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const cena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(26, 1, .1, 60);
  const grupo = new THREE.Group(); cena.add(grupo);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .6 }));
  sombra.position.set(.12, -.12, -.16); grupo.add(sombra);
  for (let i = 4; i >= 1; i--) {
    const folha = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: i === 1 ? 0xD4C4A4 : (i === 2 ? 0xB8A888 : 0x8E8068) }));
    // A posição é recalculada em medir(): o papel é esticado em Y conforme a
    // caixa, e um deslocamento fixo fazia a pilha sair torta nas janelas altas.
    folha.userData.camada = i;
    folha.position.z = -.02 * i;
    grupo.add(folha);
  }
  const papel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  grupo.add(papel);
  // Inclinação contida. O exagero anterior somava giro do grupo e desvio da
  // câmera, e o resultado deformava o texto — num documento que o agente
  // precisa LER, isso custa mais do que a profundidade rende.
  grupo.rotation.set(.045, -.10, .008);
  gl.setPixelRatio(1);
  gl.domElement.style.cssText = 'width:100%;height:100%;display:block;image-rendering:pixelated';
  el.appendChild(gl.domElement);

  let alturaUsada = 800, rolagem = 0, vivo = true;
  let girY = -.10, girX = .045, alvoY = -.10, alvoX = .045, frontal = false, arrastando = false, ultimoArrasto = 0;

  function medir() {
    const L = el.clientWidth || 480, A = el.clientHeight || 640;
    gl.setSize(Math.max(240, Math.floor(L)), Math.max(280, Math.floor(A)), false);
    const aspJanela = A / L;
    grupo.children.forEach(o => {
      o.scale.set(1, aspJanela, 1);
      // Cada folha recua para a direita e para baixo em proporção ao tamanho do
      // papel, e não por um valor fixo: assim a pilha fica reta em qualquer
      // formato de janela.
      const c = o.userData.camada;
      if (c) o.position.set(.013 * c, -.013 * c * aspJanela, -.02 * c);
    });
    sombra.position.set(.08, -.09 * aspJanela, -.16);
    sombra.scale.set(1.06, aspJanela * 1.04, 1);
    cam.aspect = L / A;
    const desvio = frontal ? 0 : 1;
    cam.position.set(.20 * desvio, .09 * desvio, (aspJanela / 2) / Math.tan(13 * Math.PI / 180) * (frontal ? 1.04 : 1.08));
    cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    const aspLona = alturaUsada / LARG;
    const visivel = Math.min(1, aspJanela / aspLona);
    tex.repeat.set(1, visivel * (alturaUsada / lona.height));
    const maxRol = Math.max(0, alturaUsada - aspJanela * LARG);
    rolagem = Math.max(0, Math.min(maxRol, rolagem));
    tex.offset.set(0, 1 - (rolagem + aspJanela * LARG) / lona.height);
    return maxRol;
  }

  function quebra(texto, larg, fonte) {
    ctx.font = fonte;
    const saida = [];
    String(texto).split('\n').forEach(par => {
      const palavras = par.split(/\s+/); let linha = '';
      palavras.forEach(w => {
        const teste = linha ? linha + ' ' + w : w;
        if (ctx.measureText(teste).width > larg) { if (linha) saida.push(linha); linha = w; } else linha = teste;
      });
      saida.push(linha);
    });
    return saida;
  }
  // desenha respeitando **negrito** e `código`
  function linhaRica(texto, x, y, fonteBase, fonteForte, fonteMono) {
    const partes = String(texto).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
    let cx = x;
    partes.forEach(parte => {
      let txt = parte, fonte = fonteBase, cor = '#2A2521', fundo = null;
      if (parte.startsWith('**')) { txt = parte.slice(2, -2); fonte = fonteForte; fundo = 'rgba(199,154,46,.35)'; }
      else if (parte.startsWith('`')) { txt = parte.slice(1, -1); fonte = fonteMono; cor = '#7A1114'; fundo = 'rgba(30,26,24,.08)'; }
      ctx.font = fonte;
      const w = ctx.measureText(txt).width;
      if (fundo) { ctx.fillStyle = fundo; ctx.fillRect(cx - 3, y - 22, w + 6, 30); }
      ctx.fillStyle = cor; ctx.fillText(txt, cx, y);
      cx += w;
    });
    return cx;
  }

  function desenhar(d, resultados) {
    ctx.clearRect(0, 0, LARG, lona.height);
    ctx.fillStyle = '#E9DFC9'; ctx.fillRect(0, 0, LARG, lona.height);
    ctx.fillStyle = 'rgba(60,45,35,.08)';
    for (let i = 0; i < 4000; i++) ctx.fillRect(Math.random() * LARG | 0, Math.random() * lona.height | 0, 3, 3);
    ctx.strokeStyle = '#B7A585'; ctx.lineWidth = 6 * K; ctx.strokeRect(10 * K, 10 * K, LARG - 20 * K, lona.height - 20 * K);
    const M = 46 * K, W = LARG - 92 * K;
    let y = 78 * K;
    ctx.fillStyle = '#7A6248'; ctx.font = F(26) + ' monospace';
    ctx.fillText('REGISTRO DA OCORRÊNCIA', M, y); y += 32 * K;
    ctx.fillText('OC-' + String(d.idx).padStart(2, '0') + '/' + String(d.total).padStart(2, '0') + '  ·  ' + String(d.nivel).toUpperCase() + '  ·  ' + String(d.elementoNome || '').toUpperCase(), M, y);
    y += 28 * K;
    ctx.fillStyle = '#A4161A'; ctx.fillRect(M, y, W, 4 * K); y += 58 * K;
    ctx.fillStyle = '#1E1A18';
    quebra(d.titulo, W, 'bold ' + F(52) + ' Georgia, serif').forEach(l => { ctx.font = 'bold ' + F(52) + ' Georgia, serif'; ctx.fillText(l, M, y); y += 58 * K; });
    y += 18 * K;
    const fonteBase = F(32) + ' system-ui, sans-serif', fonteForte = 'bold ' + F(32) + ' system-ui, sans-serif', fonteMono = F(29) + ' monospace';
    // Um parágrafo corrido, uma lista de passos ou a cara do JSON. O registro
    // é a primeira coisa que o agente lê, antes do editor: se o enunciado vira
    // texto corrido aqui, o passo a passo deixa de ser passo a passo.
    const paragrafo = (par: string, esquerda: number, largura: number) => {
      const palavras = par.split(/\s+/); let linha = '';
      const solta = () => { if (linha) { linhaRica(linha, esquerda, y, fonteBase, fonteForte, fonteMono); y += 44 * K; linha = ''; } };
      palavras.forEach(w => {
        const teste = linha ? linha + ' ' + w : w;
        ctx.font = fonteBase;
        if (ctx.measureText(teste.replace(/[*`]/g, '')).width > largura) { solta(); linha = w; } else linha = teste;
      });
      solta();
    };
    String(d.texto || '').split(/```\n?/).forEach((parte: string, p: number) => {
      if (p % 2) {
        // bloco cercado: monoespaçado, linha por linha, sem reflow
        const linhas = parte.replace(/\n$/, '').split('\n');
        const alt = linhas.length * 36 * K + 24 * K;
        ctx.fillStyle = 'rgba(30,26,24,.06)'; ctx.fillRect(M, y - 26 * K, W, alt);
        ctx.fillStyle = '#A4161A'; ctx.fillRect(M, y - 26 * K, 3 * K, alt);
        ctx.font = F(27) + ' monospace'; ctx.fillStyle = '#3A322C';
        linhas.forEach(l => { ctx.fillText(l, M + 14 * K, y); y += 36 * K; });
        y += 26 * K;
        ctx.fillStyle = '#1E1A18';
        return;
      }
      parte.split(/\n\s*\n/).filter(b => b.trim()).forEach(bloco => {
        const linhas = bloco.split('\n');
        const numerada = linhas.every(l => /^\s*\d+\.\s+/.test(l));
        const marcada = linhas.every(l => /^\s*[-•]\s+/.test(l));
        if (numerada || marcada) {
          linhas.forEach((l, k) => {
            // monoespaçada de propósito: em fonte proporcional o "1." é mais
            // estreito que o "2." e a coluna de texto sai torta.
            ctx.font = F(30) + ' monospace'; ctx.fillStyle = '#7A1114';
            ctx.fillText(numerada ? `${k + 1}.` : '•', M, y);
            ctx.fillStyle = '#1E1A18';
            paragrafo(l.replace(/^\s*(\d+\.|[-•])\s+/, ''), M + 42 * K, W - 42 * K);
          });
          y += 20 * K;
          return;
        }
        paragrafo(bloco, M, W); y += 20 * K;
      });
    });
    y += 10 * K; ctx.fillStyle = '#B7A585'; ctx.fillRect(M, y, W, 3 * K); y += 48 * K;
    ctx.fillStyle = '#7A6248'; ctx.font = F(26) + ' monospace'; ctx.fillText('AMBIENTE', M, y); y += 40 * K;
    ctx.font = F(26) + ' monospace'; ctx.fillStyle = '#3A322C';
    ['api — api.get(caminho, params=, headers=)', 'TOKEN — credencial da célula', String(d.base || '')].forEach(l => { ctx.fillText(l, M, y); y += 36 * K; });
    y += 20 * K; ctx.fillStyle = '#B7A585'; ctx.fillRect(M, y, W, 3 * K); y += 50 * K;
    ctx.fillStyle = '#7A6248'; ctx.font = F(26) + ' monospace'; ctx.fillText('EVIDÊNCIAS CONHECIDAS', M, y); y += 24 * K;
    (d.exemplos || []).forEach((ex, i) => {
      const r = resultados && resultados[i];
      const alt = (r && !r.ok ? 124 : 100) * K;
      ctx.fillStyle = r ? (r.ok ? 'rgba(47,107,69,.16)' : 'rgba(164,22,26,.14)') : 'rgba(30,26,24,.05)';
      ctx.fillRect(M, y, W, alt);
      ctx.strokeStyle = r ? (r.ok ? '#2F6B45' : '#A4161A') : '#C3B49A'; ctx.lineWidth = 3 * K;
      ctx.strokeRect(M, y, W, alt);
      ctx.fillStyle = r ? (r.ok ? '#2F6B45' : '#A4161A') : '#B7A585';
      ctx.beginPath(); ctx.arc(M + 26 * K, y + 32 * K, 11 * K, 0, 7); ctx.fill();
      ctx.fillStyle = '#2A2521'; ctx.font = F(26) + ' monospace';
      ctx.fillText(String(ex.call).slice(0, 44), M + 50 * K, y + 40 * K);
      ctx.fillStyle = '#7A6248'; ctx.font = F(24) + ' monospace';
      ctx.fillText('deve dar ' + String(ex.expected).slice(0, 38), M + 50 * K, y + 74 * K);
      if (r && !r.ok) { ctx.fillStyle = '#A4161A'; ctx.fillText('deu ' + String(r.got).slice(0, 36), M + 50 * K, y + 106 * K); }
      y += alt + 16 * K;
    });
    // carimbo girado no canto do papel
    ctx.save(); ctx.translate(LARG - 190 * K, 150 * K); ctx.rotate(-.14);
    ctx.strokeStyle = 'rgba(164,22,26,.75)'; ctx.lineWidth = 4 * K;
    ctx.strokeRect(-110 * K, -30 * K, 220 * K, 60 * K);
    ctx.fillStyle = 'rgba(164,22,26,.8)'; ctx.font = 'bold ' + F(26) + ' monospace';
    ctx.textAlign = 'center'; ctx.fillText(String(d.carimbo || 'CONFIDENCIAL'), 0, 9 * K);
    ctx.textAlign = 'left'; ctx.restore();
    y += 30 * K;
    alturaUsada = Math.min(lona.height, y);
    tex.needsUpdate = true;
    medir();
  }

  const aoRolar = e => {
    const aspJanela = (el.clientHeight || 640) / (el.clientWidth || 480);
    if (alturaUsada <= aspJanela * LARG) return;      // dossiê cabe inteiro: não sequestra a roda
    e.preventDefault(); rolagem += e.deltaY * 1.6; medir();
  };
  el.addEventListener('wheel', aoRolar, { passive: false });

  let px = 0, py = 0;
  const aoPegar = e => {
    arrastando = true; px = e.clientX; py = e.clientY;
    el.setPointerCapture?.(e.pointerId); el.style.cursor = 'grabbing';
  };
  const aoMover = e => {
    if (!arrastando) return;
    alvoY = Math.max(-.85, Math.min(.85, alvoY + (e.clientX - px) * .006));
    alvoX = Math.max(-.5, Math.min(.5, alvoX - (e.clientY - py) * .005));
    px = e.clientX; py = e.clientY; ultimoArrasto = performance.now();
  };
  const aoSoltar = e => { arrastando = false; el.releasePointerCapture?.(e.pointerId); el.style.cursor = 'grab'; ultimoArrasto = performance.now(); };
  const aoCentralizar = () => {
    frontal = !frontal;
    alvoY = frontal ? 0 : -.19; alvoX = frontal ? 0 : .08;
    ultimoArrasto = performance.now(); medir();
  };
  el.style.cursor = 'grab';
  el.addEventListener('pointerdown', aoPegar);
  el.addEventListener('pointermove', aoMover);
  el.addEventListener('pointerup', aoSoltar);
  el.addEventListener('pointercancel', aoSoltar);
  el.addEventListener('dblclick', aoCentralizar);
  const relogio = new THREE.Clock();
  (function loop() {
    if (!vivo) return;
    const t = relogio.getElapsedTime();
    girY += (alvoY - girY) * (arrastando ? .5 : .1);
    girX += (alvoX - girX) * (arrastando ? .5 : .1);
    const parado = !arrastando && performance.now() - ultimoArrasto > 2500;
    grupo.rotation.y = girY + (parado ? Math.sin(t * .35) * .026 : 0);
    grupo.rotation.x = girX + (parado ? Math.sin(t * .27) * .016 : 0);
    grupo.position.y = parado ? Math.sin(t * .8) * .006 : 0;
    gl.render(cena, cam);
    requestAnimationFrame(loop);
  })();
  addEventListener('resize', medir);
  return {
    desenhar,
    destruir() {
      vivo = false;
      el.removeEventListener('wheel', aoRolar);
      el.removeEventListener('pointerdown', aoPegar); el.removeEventListener('pointermove', aoMover);
      el.removeEventListener('pointerup', aoSoltar); el.removeEventListener('pointercancel', aoSoltar);
      el.removeEventListener('dblclick', aoCentralizar);
      removeEventListener('resize', medir);
      try { gl.dispose(); } catch {} el.innerHTML = '';
    }
  };
}

function criarAmpulhetaHUD(el, larg = 28, alt = 46) {
  if (!el) return null;
  let gl;
  try { gl = new THREE.WebGLRenderer({ antialias: false, alpha: true }); } catch { return null; }
  // a resolução interna é pequena de propósito: é ela, ampliada, que faz o pixel.
  // no telão ela sobe, senão o bloco fica grosso demais para a distância do projetor.
  gl.setPixelRatio(1); gl.setSize(larg, alt, false);
  gl.domElement.style.cssText = 'width:100%;height:100%;image-rendering:pixelated;display:block';
  el.appendChild(gl.domElement);
  const cena = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1.35, 1.35, 2.2, -2.2, .1, 50);
  cam.position.set(2.6, 2.2, 3.4); cam.lookAt(0, .75, 0);
  // no HUD de 46px o vidro quase translúcido bastava; grande, ele sumia contra
  // o preto e a peça lia como areia flutuando. Sobe a opacidade e ganha aresta.
  const vidro = new THREE.MeshStandardMaterial({ color: 0xE8E0D2, transparent: true, opacity: .4, roughness: .25 });
  const aresta = new THREE.LineBasicMaterial({ color: 0xE8E0D2, transparent: true, opacity: .5 });
  const areia = new THREE.MeshBasicMaterial({ color: 0xE3A21A });
  const madeira = new THREE.MeshStandardMaterial({ color: 0x6B5136, roughness: .9 });
  const g = new THREE.Group();
  const cima = new THREE.Mesh(new THREE.ConeGeometry(.5, .9, 6), vidro); cima.position.y = .95; cima.rotation.x = Math.PI;
  const baixo = new THREE.Mesh(new THREE.ConeGeometry(.5, .9, 6), vidro); baixo.position.y = .05;
  // O vidro vai de y=-.4 (base do bulbo de baixo) a y=1.4 (topo do de cima),
  // com o gargalo em y=.5. Tudo abaixo é ancorado nesses três números.
  const FUNDO = -0.4, GARGALO = 0.5, TOPO = 1.4
  // areia de cima: o que resta é a parte do funil junto ao gargalo, então ela
  // encolhe ancorada no bico — não no centro, senão descola do gargalo.
  const aCima = new THREE.Mesh(new THREE.ConeGeometry(.44, .78, 6), areia); aCima.position.y = .92; aCima.rotation.x = Math.PI;
  // monte de baixo: cone unitário, redimensionado a cada quadro para caber
  // dentro do bulbo. Antes tinha raio fixo .44 e atravessava a parede do vidro.
  const aBaixo = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 6), areia); aBaixo.position.y = FUNDO;
  const fio = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .5, 4), areia); fio.position.y = .55;
  const tampa = new THREE.Mesh(new THREE.BoxGeometry(1.3, .14, 1.3), madeira); tampa.position.y = 1.44;
  const pe = new THREE.Mesh(new THREE.BoxGeometry(1.3, .14, 1.3), madeira); pe.position.y = FUNDO - .07;
  // montantes ligando as tábuas: é o que faz a peça ler como ampulheta
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const alturaPoste = (TOPO + .04) - (FUNDO - .04)
    const poste = new THREE.Mesh(new THREE.BoxGeometry(.1, alturaPoste, .1), madeira);
    poste.position.set(Math.cos(a) * .55, FUNDO - .04 + alturaPoste / 2, Math.sin(a) * .55);
    g.add(poste);
  }
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(cima.geometry), aresta).translateY(.95).rotateX(Math.PI));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(baixo.geometry), aresta).translateY(.05));
  const graos = [];
  for (let i = 0; i < 6; i++) {
    const grao = new THREE.Mesh(new THREE.BoxGeometry(.055, .055, .055), areia);
    grao.userData.fase = i / 6;
    g.add(grao); graos.push(grao);
  }
  g.add(cima, baixo, aCima, aBaixo, fio, tampa, pe); cena.add(g);
  cena.add(new THREE.AmbientLight(0xE8D8B0, 1.8));
  const luz = new THREE.PointLight(0xF0B060, 14, 9, 2); luz.position.set(2, 2.4, 2.6); cena.add(luz);
  let frac = 1, vivo = true;
  const relogio = new THREE.Clock();
  (function loop() {
    if (!vivo) return;
    const t = relogio.getElapsedTime();
    g.rotation.y = t * .5;
    const f = Math.max(0, Math.min(1, frac));
    // cima: encolhe presa no gargalo
    aCima.scale.set(f, f, f); aCima.position.y = GARGALO + .39 * f;
    // baixo: monte com a base no fundo do bulbo. O raio acompanha a parede do
    // vidro naquela altura, com folga, para nunca escapar pelos lados.
    const alturaMonte = Math.max(.02, (1 - f) * (GARGALO - FUNDO) * .94);
    aBaixo.scale.set(.46, alturaMonte, .46);
    aBaixo.position.y = FUNDO + .02 + alturaMonte / 2;
    const topoMonte = FUNDO + .02 + alturaMonte;
    const correndo = f > .02 && f < .99;
    fio.visible = correndo;
    if (correndo) {
      fio.scale.y = Math.max(.05, (GARGALO - topoMonte) / .5);
      fio.position.y = (GARGALO + topoMonte) / 2;
    }
    // cada grão desce do gargalo até o monte de baixo e recomeça, defasado dos outros
    graos.forEach((grao) => {
      grao.visible = correndo;
      if (!correndo) return;
      const q = (t * 1.6 + grao.userData.fase) % 1;
      grao.position.set(0, GARGALO - q * (GARGALO - topoMonte), 0);
      grao.scale.setScalar(1 - q * .35);
    });
    areia.color.setHex(f < .2 ? 0xD62828 : 0xE3A21A);
    gl.render(cena, cam);
    requestAnimationFrame(loop);
  })();
  return { tempo(v) { frac = v; }, destruir() { vivo = false; try { gl.dispose(); } catch {} el.innerHTML = ''; } };
}
export const abrirDossie3D = (el: HTMLElement | null): Dossie3D | null => criarDossie3D(el)
export const abrirAmpulheta = (el: HTMLElement | null, larg = 28, alt = 46): Ampulheta | null =>
  criarAmpulhetaHUD(el, larg, alt)
