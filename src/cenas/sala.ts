// Cena 3D da sala — portada da v1 sem alteração de geometria, luz ou tempo.
//
// É código imperativo de three.js já afinado (resolução por fase, blending
// aditivo das chamas, layout calculado do quadro). O port trocou só o acesso
// ao three, que antes vinha do window, e o empacotamento. Tipar linha a linha
// agora significaria reescrever a cena; isso fica para quando ela for
// refatorada de verdade.
// @ts-nocheck
import * as THREE from 'three'

export const CORES3D = {
  sangue: 0xa4161a,
  morte: 0x8d93a0,
  conhecimento: 0xc79a2e,
  energia: 0x8a3fd1,
  medo: 0x2e5aac,
  orquidea: 0xd62828,
}

export const ORDEM_EL = ['conhecimento', 'morte', 'energia', 'sangue', 'medo', 'orquidea']

// Globais que a v1 tinha no escopo do arquivo único e o port precisava trazer:
// sem elas o quadro estoura no instante em que recebe o primeiro agente.
const PALETA3D = [0xc79a2e, 0xa4161a, 0x8a3fd1, 0x2e5aac, 0x8d93a0, 0xd62828, 0x3f6f63, 0x7a3b2e]

const cargoCurto = (pts) => (pts >= 6000 ? 'INVESTIG.' : pts >= 2500 ? 'AGENTE' : 'RECRUTA')

/** Na v1 havia correção de relógio contra o servidor; aqui o relógio é local. */
const now = () => Date.now()

export type Variante = 'sala' | 'mesa'

export type Sala3D = {
  estado: (novo: Record<string, unknown>) => void
  fagulha: (...a: unknown[]) => void
  quadro: (lista: unknown[]) => void
  podio: (lista: unknown[]) => void
  fps: () => number
  destruir: () => void
}

function construir(variante) {
  let gl;
  try { gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { return null; }
  const raiz = document.createElement('div');
  raiz.className = 'cena3d' + (variante === 'mesa' ? ' cena-mesa' : '');
  document.body.insertBefore(raiz, document.body.firstChild);
  const ESCALA_PADRAO = variante === 'mesa' ? 5 : 4;
  let ESCALA = ESCALA_PADRAO;
  gl.setPixelRatio(1);
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.1;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.BasicShadowMap;
  raiz.appendChild(gl.domElement);

  const cena = new THREE.Scene();
  cena.background = new THREE.Color(0x07060A);
  cena.fog = new THREE.FogExp2(0x140F16, 0.03);
  const D = variante === 'mesa' ? 6.2 : 8.2;
  let asp = innerWidth / innerHeight;
  const cam = new THREE.OrthographicCamera(-D * asp, D * asp, D, -D, 0.1, 200);
  const mat = (c, r = 1) => new THREE.MeshStandardMaterial({ color: c, roughness: r });

  const raioChao = variante === 'mesa' ? 4.5 : 8.2;
  const chao = new THREE.Group();
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    if (Math.hypot(x, z) > raioChao) continue;
    const h = 0.22 + Math.random() * 0.06;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.96, h, 0.96),
      mat(new THREE.Color(0x3B343A).offsetHSL(0, 0, (Math.random() - .5) * .06), .95));
    t.position.set(x, -h / 2, z); t.receiveShadow = true; chao.add(t);
  }
  cena.add(chao);

  const selo = new THREE.Group();
  const anel = (r, c, o) => {
    const p = [];
    for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; p.push(new THREE.Vector3(Math.cos(a) * r, .02, Math.sin(a) * r)); }
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o }));
  };
  const rs = variante === 'mesa' ? 3.4 : 5.2;
  selo.add(anel(rs + .4, 0xA4161A, .75), anel(rs - .3, 0xC79A2E, .35));
  const hex = [];
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 - Math.PI / 2; hex.push(new THREE.Vector3(Math.cos(a) * rs, .02, Math.sin(a) * rs)); }
  selo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(hex), new THREE.LineBasicMaterial({ color: 0xA4161A, transparent: true, opacity: .9 })));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 - Math.PI / 2, b = ((i + 2) % 6) / 6 * Math.PI * 2 - Math.PI / 2;
    selo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(Math.cos(a) * rs, .02, Math.sin(a) * rs), new THREE.Vector3(Math.cos(b) * rs, .02, Math.sin(b) * rs)]),
      new THREE.LineBasicMaterial({ color: 0x7A1114, transparent: true, opacity: .5 })));
  }
  cena.add(selo);

  const marcas = [];
  if (variante === 'sala') {
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 - Math.PI / 2, r = 6.6, g = new THREE.Group();
      g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(.46, .58, 2.6, 6), mat(0x584C48, .9));
      pil.position.y = 1.3; pil.castShadow = true; g.add(pil);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.75, .85, .3, 6), mat(0x241E20, .95));
      base.position.y = .15; g.add(base);
      const cor = CORES3D[ORDEM_EL[i]];
      const chama = new THREE.Group(); chama.position.y = 2.75;
      const linguas = [];
      const camadas = [
        { r: .34, h: 1.05, c: cor, o: .55 },
        { r: .24, h: .78, c: 0xF2C66A, o: .7 },
        { r: .13, h: .5, c: 0xFFF0C4, o: .9 }
      ];
      camadas.forEach((c, k) => {
        const l = new THREE.Mesh(new THREE.ConeGeometry(c.r, c.h, 6),
          new THREE.MeshBasicMaterial({ color: c.c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        l.position.y = c.h / 2 + k * .04; l.userData = { base: c.o, fase: Math.random() * 6, h: c.h };
        chama.add(l); linguas.push(l);
      });
      g.add(chama);
      const brasa = new THREE.Mesh(new THREE.IcosahedronGeometry(.18, 0), new THREE.MeshBasicMaterial({ color: cor }));
      brasa.position.y = 2.72; g.add(brasa);
      const luz = new THREE.PointLight(cor, 0, 13, 1.7); luz.position.y = 3.1; g.add(luz);
      cena.add(g);
      marcas.push({ g, chama, linguas, brasa, luz, cor, fase: Math.random() * 6 });
    }
  }

  const paredes = new THREE.Group();
  if (variante === 'sala') {
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, r = 11.5;
      const p = new THREE.Mesh(new THREE.BoxGeometry(7.4, 7, .7), mat(0x332D33, .95));
      p.position.set(Math.cos(a) * r, 3.5, Math.sin(a) * r); p.lookAt(0, 3.5, 0);
      p.receiveShadow = true; p.castShadow = true; p.userData.dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      paredes.add(p);
      const tocha = new THREE.PointLight(0xD98A3A, 3.2, 11, 2);
      tocha.position.set(Math.cos(a) * (r - 1.2), 4.2, Math.sin(a) * (r - 1.2));
      paredes.add(tocha);
    }
    cena.add(paredes);
  }

  // sigilos originais, desenhados em pixel (32x32) — um por elemento
  function sigiloTextura(elemento) {
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const x = c.getContext('2d');
    const cor = '#' + CORES3D[elemento].toString(16).padStart(6, '0');
    x.clearRect(0, 0, 48, 48);
    x.fillStyle = cor;
    const px = (a, b, w = 2, h = 2) => x.fillRect(Math.round(a), Math.round(b), w, h);
    const linha = (x1, y1, x2, y2, esp = 2) => {
      const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
      for (let i = 0; i <= n; i++) px(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, esp, esp);
    };
    const arco = (raio, de, ate, esp = 2) => {
      for (let a = de; a <= ate; a += 2) { const r = a * Math.PI / 180; px(24 + Math.cos(r) * raio, 24 + Math.sin(r) * raio, esp, esp); }
    };
    if (elemento === 'sangue') {          // cruz invertida, braço largo embaixo
      linha(24, 4, 24, 44, 3);
      linha(12, 16, 36, 16, 3);
      linha(8, 36, 40, 36, 3);
      px(6, 34, 4, 6); px(38, 34, 4, 6);
    }
    if (elemento === 'energia') {         // seta ascendente com alas em V
      linha(24, 6, 16, 26, 3); linha(24, 6, 30, 22, 3);
      linha(24, 14, 24, 44, 3);
      linha(6, 22, 18, 34, 3); linha(18, 34, 24, 26, 3);
      linha(42, 22, 30, 34, 3); linha(30, 34, 24, 26, 3);
      linha(14, 30, 24, 44, 2); linha(34, 30, 24, 44, 2);
    }
    if (elemento === 'conhecimento') {    // espiral radiada com haste
      for (let a = 0, r = 4; a < 900; a += 6, r += 0.052) {
        const rad = a * Math.PI / 180; px(24 + Math.cos(rad) * r, 24 + Math.sin(rad) * r, 2, 2);
      }
      linha(24, 2, 24, 46, 2);
      linha(8, 10, 40, 38, 2); linha(40, 10, 8, 38, 2);
    }
    if (elemento === 'medo') {            // olho fechado dentro do círculo partido
      arco(18, 200, 340, 2); arco(18, 20, 160, 2);
      arco(11, 190, 350, 2);
      linha(14, 24, 24, 30, 2); linha(24, 30, 34, 24, 2);
      px(22, 14, 4, 4);
      linha(24, 34, 24, 44, 2);
    }
    if (elemento === 'morte') {           // cruz de traço quebrado sobre a lápide
      linha(24, 6, 24, 42, 3);
      linha(13, 18, 35, 18, 3);
      arco(17, 200, 340, 2);
      px(14, 40, 4, 4); px(30, 40, 4, 4);
    }
    if (elemento === 'orquidea') {        // seis pétalas convergindo no núcleo
      for (let a = 0; a < 360; a += 60) {
        const r = a * Math.PI / 180;
        for (let d = 5; d <= 19; d++) {
          const w = d < 14 ? 3 : 2;
          px(24 + Math.cos(r) * d + Math.sin(r) * Math.sin(d / 3) * 1.5,
             24 + Math.sin(r) * d - Math.cos(r) * Math.sin(d / 3) * 1.5, w, w);
        }
      }
      arco(21, 0, 360, 1);
      px(21, 21, 6, 6);
    }
    const tx = new THREE.CanvasTexture(c);
    tx.magFilter = THREE.NearestFilter; tx.minFilter = THREE.NearestFilter;
    return tx;
  }
  const sigilos = {};
  ORDEM_EL.forEach(e => sigilos[e] = sigiloTextura(e));
  const sigilo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: sigilos[ORDEM_EL[0]], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  sigilo.position.set(0, 4.6, 0); cena.add(sigilo);

  const lona = document.createElement('canvas'); lona.width = 256; lona.height = 320;
  const ctx = lona.getContext('2d');
  const textura = new THREE.CanvasTexture(lona);
  textura.magFilter = THREE.NearestFilter; textura.minFilter = THREE.NearestFilter;
  const doc = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.25),
    new THREE.MeshBasicMaterial({ map: textura, transparent: true, opacity: 0, side: THREE.DoubleSide, fog: false }));
  doc.position.set(0, 4.1, 0); cena.add(doc);
  const luzDoc = new THREE.PointLight(0xE8C77A, 0, 9, 2); cena.add(luzDoc);

  function quebrar(texto, largura, fonte) {
    ctx.font = fonte;
    const palavras = String(texto || '').replace(/\*\*/g, '').replace(/`/g, '').split(/\s+/);
    const linhas = []; let atual = '';
    palavras.forEach(w => {
      const teste = atual ? atual + ' ' + w : w;
      if (ctx.measureText(teste).width > largura) { if (atual) linhas.push(atual); atual = w; } else atual = teste;
    });
    if (atual) linhas.push(atual);
    return linhas;
  }
  function desenharDoc(d) {
    ctx.fillStyle = '#E4D9C3'; ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = 'rgba(60,45,35,.10)';
    for (let i = 0; i < 1200; i++) ctx.fillRect(Math.random() * 256 | 0, Math.random() * 320 | 0, 2, 2);
    // manchas de café e borda queimada
    ctx.fillStyle = 'rgba(120,80,40,.10)';
    ctx.beginPath(); ctx.arc(210, 60, 26, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8A7458'; ctx.lineWidth = 4; ctx.strokeRect(10, 10, 236, 300);
    // cabeçalho
    ctx.fillStyle = '#A4161A'; ctx.fillRect(22, 26, 212, 10);
    ctx.fillStyle = '#3A322C'; ctx.fillRect(22, 44, 120, 6);
    ctx.fillRect(22, 56, 80, 6);
    // número da ocorrência, grande
    ctx.fillStyle = '#1E1A18'; ctx.font = 'bold 54px monospace';
    ctx.fillText('OC' + String(d.idx).padStart(2, '0'), 22, 118);
    ctx.fillStyle = '#7A6248'; ctx.font = '16px monospace';
    ctx.fillText(String(d.nivel || '').toUpperCase(), 24, 142);
    // linhas do "texto"
    ctx.fillStyle = 'rgba(58,50,44,.55)';
    let y = 164;
    for (let i = 0; i < 9; i++) { ctx.fillRect(24, y, 150 + Math.random() * 60, 5); y += 14; }
    // carimbo
    ctx.save(); ctx.translate(170, 268); ctx.rotate(-.16);
    ctx.strokeStyle = 'rgba(164,22,26,.8)'; ctx.lineWidth = 4; ctx.strokeRect(-62, -22, 124, 44);
    ctx.fillStyle = 'rgba(164,22,26,.85)'; ctx.font = 'bold 15px monospace'; ctx.fillText('CONFIDENCIAL', -56, 6);
    ctx.restore();
    textura.needsUpdate = true;
  }

  const ampulheta = new THREE.Group();
  const vidro = new THREE.MeshStandardMaterial({ color: 0xE8E0D2, transparent: true, opacity: .2, roughness: .3 });
  const matAreia = new THREE.MeshBasicMaterial({ color: 0xE3A21A });
  const cima = new THREE.Mesh(new THREE.ConeGeometry(.5, .9, 6), vidro); cima.position.y = .95; cima.rotation.x = Math.PI;
  const baixo = new THREE.Mesh(new THREE.ConeGeometry(.5, .9, 6), vidro); baixo.position.y = .05;
  const areiaCima = new THREE.Mesh(new THREE.ConeGeometry(.44, .78, 6), matAreia); areiaCima.position.y = .92; areiaCima.rotation.x = Math.PI;
  const areiaBaixo = new THREE.Mesh(new THREE.ConeGeometry(.44, .1, 6), matAreia); areiaBaixo.position.y = .06;
  const fio = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .5, 4), matAreia); fio.position.y = .55;
  const madeira = new THREE.MeshStandardMaterial({ color: 0x6B5136, roughness: .9 });
  const tampa = new THREE.Mesh(new THREE.BoxGeometry(1.3, .14, 1.3), madeira); tampa.position.y = 1.44;
  const pe = new THREE.Mesh(new THREE.BoxGeometry(1.3, .14, 1.3), madeira); pe.position.y = -.04;
  const luzAmp = new THREE.PointLight(0xE3A21A, 0, 7, 2); luzAmp.position.y = 1;
  ampulheta.add(cima, baixo, areiaCima, areiaBaixo, fio, tampa, pe, luzAmp);
  ampulheta.visible = false; ampulheta.scale.setScalar(variante === 'mesa' ? 2.9 : 1.35);
  cena.add(ampulheta);

  // esfera central e ritual final
  const nucleo = new THREE.Group(); cena.add(nucleo);
  const esfera = new THREE.Mesh(new THREE.IcosahedronGeometry(.55, 1),
    new THREE.MeshBasicMaterial({ color: 0x6B1418, transparent: true, opacity: .5 }));
  esfera.position.y = 1.6; nucleo.add(esfera);
  const luzNucleo = new THREE.PointLight(0xD62828, .6, 14, 2); luzNucleo.position.y = 1.6; nucleo.add(luzNucleo);
  const petalas = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(.5, 8, 6),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xD62828 : 0xA4161A, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const a = i / 6 * Math.PI * 2;
    p.scale.set(.32, .1, 1.5);
    p.position.set(Math.cos(a) * .9, 1.6, Math.sin(a) * .9);
    p.rotation.y = -a;
    nucleo.add(p); petalas.push(p);
  }
  const feixes = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 4),
      new THREE.MeshBasicMaterial({ color: CORES3D[ORDEM_EL[i]], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    cena.add(f); feixes.push(f);
  }

  cena.add(new THREE.AmbientLight(0x35304A, 1));
  const lua = new THREE.DirectionalLight(0x8FA2D0, .75); lua.position.set(-8, 14, -6);
  lua.castShadow = true; lua.shadow.mapSize.set(512, 512); cena.add(lua);
  const lanterna = new THREE.PointLight(0xF0B060, 3.6, 18, 1.7); lanterna.position.set(0, 3.6, 0); cena.add(lanterna);

  const pts = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) { pts[i * 3] = (Math.random() - .5) * 20; pts[i * 3 + 1] = Math.random() * 9; pts[i * 3 + 2] = (Math.random() - .5) * 20; }
  const geoPo = new THREE.BufferGeometry(); geoPo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const poeira = new THREE.Points(geoPo, new THREE.PointsMaterial({ color: 0xC9B79A, size: .09, transparent: true, opacity: .45 }));
  cena.add(poeira);

  // placas com nome, desenhadas em pixel
  function placa(texto, pontos, cargo, cor) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 152;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(10,8,12,.94)'; x.fillRect(0, 0, 512, 152);
    x.strokeStyle = cor; x.lineWidth = 6; x.strokeRect(4, 4, 504, 144);
    x.fillStyle = cor; x.fillRect(4, 4, 12, 144);
    x.fillStyle = '#F4EEE2'; x.font = 'bold 50px monospace';
    x.fillText(String(texto).toUpperCase().slice(0, 13), 30, 60);
    x.fillStyle = '#FFD98A'; x.font = 'bold 44px monospace';
    x.fillText(String(pontos).toUpperCase(), 30, 116);
    const largPts = x.measureText(String(pontos).toUpperCase()).width;
    x.fillStyle = cor; x.fillRect(38 + largPts, 92, 3, 28);
    x.fillStyle = '#E8E0D2'; x.font = 'bold 36px monospace';
    x.fillText(String(cargo).toUpperCase(), 54 + largPts, 114);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    return t;
  }

  // quadro de agentes: barras 3D que crescem
  const quadro = new THREE.Group(); quadro.visible = false; cena.add(quadro);
  const fundoQuadro = new THREE.Mesh(new THREE.PlaneGeometry(21, 10.5),
    new THREE.MeshBasicMaterial({ color: 0x0B0910, transparent: true, opacity: .88, fog: false }));
  fundoQuadro.position.set(0, 3.9, 6.2); quadro.add(fundoQuadro);
  const moldura = new THREE.Mesh(new THREE.PlaneGeometry(21.4, 10.9),
    new THREE.MeshBasicMaterial({ color: 0xA4161A, transparent: true, opacity: .35, fog: false }));
  moldura.position.set(0, 3.9, 6.1); quadro.add(moldura);
  let barras = [];
  function montarQuadro(lista) {
    for (let i = quadro.children.length - 1; i >= 0; i--) {
      const o = quadro.children[i];
      if (o === fundoQuadro || o === moldura) continue;
      quadro.remove(o); o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose();
    }
    barras = [];
    const linhas = Math.min(6, (lista || []).length);
    if (!linhas) return;
    // layout calculado pela tela: cabe na largura e na altura, sem invadir a sala
    const meiaLarg = D * (innerWidth / innerHeight) * .86;   // margem de segurança nas bordas
    const RAZAO = 512 / 152, ALTURA_UTIL = 7.4, CENTRO_Y = 4.9, Z = 8.5;
    const espaco = Math.min(1.5, ALTURA_UTIL / linhas);
    let alturaPlaca = espaco * .82;
    let larguraPlaca = alturaPlaca * RAZAO;
    const larguraMax = Math.min(6.4, meiaLarg * .5);
    if (larguraPlaca > larguraMax) { larguraPlaca = larguraMax; alturaPlaca = larguraPlaca / RAZAO; }
    const esqPlaca = -meiaLarg + larguraPlaca / 2;
    const inicioBarra = esqPlaca + larguraPlaca / 2 + .6;
    const barraMax = Math.max(2, meiaLarg - .4 - inicioBarra);
    const topo = CENTRO_Y + (linhas - 1) * espaco / 2;
    const max = Math.max(1, ...lista.map(l => l.total));
    fundoQuadro.geometry.dispose(); moldura.geometry.dispose();
    fundoQuadro.geometry = new THREE.PlaneGeometry(meiaLarg * 2 + .9, linhas * espaco + 1.4);
    moldura.geometry = new THREE.PlaneGeometry(meiaLarg * 2 + 1.2, linhas * espaco + 1.7);
    fundoQuadro.position.set(0, CENTRO_Y, Z - .3);
    moldura.position.set(0, CENTRO_Y, Z - .4);
    lista.slice(0, linhas).forEach((l, i) => {
      const cor = new THREE.Color(PALETA3D[i % PALETA3D.length]);
      const y = topo - i * espaco;
      const barra = new THREE.Mesh(new THREE.BoxGeometry(1, alturaPlaca * .62, .4),
        new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: .45, roughness: .8 }));
      barra.position.set(inicioBarra, y, Z);
      barra.scale.x = .01;
      barra.userData.alvo = Math.max(.6, (l.total / max) * barraMax);
      barra.userData.inicio = inicioBarra;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(larguraPlaca, alturaPlaca),
        new THREE.MeshBasicMaterial({ map: placa(l.name, l.total + ' PTS', cargoCurto(l.total), '#' + cor.getHexString()), transparent: true, fog: false }));
      pl.position.set(esqPlaca, y, Z + .2);
      quadro.add(barra, pl);
      barras.push({ barra, placa: pl, l });
    });
  }

  // ranking final: coluna lateral compacta, deixando a orquídea livre no centro
  const podio = new THREE.Group(); podio.visible = false; cena.add(podio);
  let colunas = [];
  function montarPodio(lista) {
    for (let i = podio.children.length - 1; i >= 0; i--) {
      const o = podio.children[i];
      podio.remove(o); o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose();
    }
    colunas = [];
    const cores = [0xD62828, 0xC79A2E, 0x8D93A0, 0x8A3FD1, 0x2E5AAC];
    const meiaLarg = D * (innerWidth / innerHeight) * .86, RAZAO = 512 / 152, Z = 8;
    const itens = (lista || []).filter(Boolean).slice(0, 5);
    if (!itens.length) return;
    let larg = Math.min(6, meiaLarg * .44);
    let alt = larg / RAZAO;
    const espaco = alt * 1.5;
    const xPlaca = -meiaLarg + larg / 2 + .4;
    const topo = 2.6 + (itens.length - 1) * espaco / 2;
    itens.forEach((p, i) => {
      const cor = cores[i % cores.length], y = topo - i * espaco;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(larg, alt),
        new THREE.MeshBasicMaterial({ map: placa((i + 1) + '. ' + p.name, p.total + ' PTS', cargoCurto(p.total), '#' + new THREE.Color(cor).getHexString()), transparent: true, fog: false }));
      pl.position.set(xPlaca, y, Z);
      pl.scale.setScalar(.01);
      const bloco = new THREE.Mesh(new THREE.BoxGeometry(.22, alt * .85, .22),
        new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: .6, roughness: .8 }));
      bloco.position.set(xPlaca - larg / 2 - .45, y, Z);
      podio.add(bloco, pl);
      colunas.push({ bloco, placa: pl, pos: i + 1 });
    });
  }

  const fagulhas = [];
  function fagulha(indice) {
    const m = marcas[indice] || marcas[0]; if (!m) return;
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 0), new THREE.MeshBasicMaterial({ color: 0xE8C77A, transparent: true }));
    f.position.set((Math.random() - .5) * 4, .4, (Math.random() - .5) * 4);
    cena.add(f); fagulhas.push({ f, t: 0, alvo: m.g.position.clone().setY(2.9) });
  }

  let estado = { fase: 'lobby', ativo: -1, marcas: [], tempoFrac: 1, doc: null };
  const olharAtual = new THREE.Vector3(0, 1.2, 0);
  let tEntradaFim = 0;
  let rodando = true, quadros = 0, t0 = performance.now(), fpsMedio = 60;
  const relogio = new THREE.Clock();

  function loop() {
    if (!rodando) return;
    const t = relogio.getElapsedTime();
    const naOcorrencia = estado.fase === 'ocorrencia';
    const fase = estado.fase;
    escalaPara(fase);
    const raio = variante === 'mesa' ? 10 : 15;
    const giro = naOcorrencia ? .012 : .045;
    // posição desejada da câmera muda com a fase e é interpolada (transição suave)
    let destinoCam, alvoOlhar;
    if (variante === 'sala' && (fase === 'quadro' || fase === 'fim')) {
      destinoCam = fase === 'fim' ? new THREE.Vector3(1.6, 5.4, 16) : new THREE.Vector3(0, 6.2, 16);
      alvoOlhar = new THREE.Vector3(fase === 'fim' ? -.4 : 0, fase === 'fim' ? 2.6 : 3.9, 0);
    } else {
      destinoCam = variante === 'mesa'
        ? new THREE.Vector3(9 + Math.sin(t * .12) * .6, 7.5, 11)
        : new THREE.Vector3(Math.cos(t * giro) * raio, 12 + Math.sin(t * .3) * .2, Math.sin(t * giro) * raio);
      alvoOlhar = new THREE.Vector3(0, variante === 'mesa' ? 2 : 1.2, 0);
    }
    cam.position.lerp(destinoCam, fase === 'quadro' || fase === 'fim' ? .035 : .18);
    olharAtual.lerp(alvoOlhar, .06);
    cam.lookAt(olharAtual);
    const zoomAlvo = 1;
    cam.zoom += (zoomAlvo - cam.zoom) * .04; cam.updateProjectionMatrix();

    // quadro de agentes
    quadro.visible = variante === 'sala' && fase === 'quadro';
    if (quadro.visible) barras.forEach((b, i) => {
      b.barra.scale.x += (b.barra.userData.alvo - b.barra.scale.x) * (.04 + i * .002);
      b.barra.position.x = b.barra.userData.inicio + b.barra.scale.x / 2;
      b.barra.material.emissiveIntensity = .4 + Math.sin(t * 3 + i) * .08;
    });
    // pódio
    if (fase === 'fim' && !podio.visible) tEntradaFim = t;
    podio.visible = variante === 'sala' && fase === 'fim';
    if (podio.visible) colunas.forEach((c, i) => {
      const alvo = Math.min(1, Math.max(0, (t - tEntradaFim) * 1.2 - i * .3));
      c.placa.scale.setScalar(c.placa.scale.x + (alvo - c.placa.scale.x) * .12);
      c.bloco.material.emissiveIntensity = .5 + Math.sin(t * 3 + i) * .15;
    });
    selo.rotation.y = t * .02; poeira.rotation.y = t * .012;
    const olho = cam.position.clone().normalize();
    const semParedes = variante === 'sala' && (fase === 'quadro' || fase === 'fim');
    paredes.children.forEach(o => { if (o.userData.dir) o.visible = !semParedes && o.userData.dir.dot(olho) < .25; });
    lanterna.intensity = 3.6 * (1 + Math.sin(t * 9) * .06 + Math.sin(t * 23) * .03);

    marcas.forEach((m, i) => {
      const ativo = i === estado.ativo && naOcorrencia;
      const selada = estado.marcas[i] === true, falhou = estado.marcas[i] === 'falhou';
      const alvoI = selada ? 7.5 + Math.sin(t * 7 + m.fase) * .9 : ativo ? 4.5 + Math.sin(t * 4 + m.fase) * 1.6 : falhou ? 1.4 : .25;
      m.luz.intensity += (alvoI - m.luz.intensity) * .08;
      const aceso = selada || ativo;
      m.linguas.forEach((l, k) => {
        const tremor = 1 + Math.sin(t * (7 + k * 3) + l.userData.fase) * .18 + Math.sin(t * (17 + k * 5)) * .08;
        const alvoO = aceso ? l.userData.base : falhou ? .18 : .06;
        l.material.opacity += (alvoO - l.material.opacity) * .1;
        l.scale.set(tremor * .9, aceso ? tremor : .5, tremor * .9);
        l.position.x = Math.sin(t * (3 + k) + l.userData.fase) * .04;
        l.position.z = Math.cos(t * (2.4 + k) + l.userData.fase) * .04;
      });
      m.chama.rotation.y = t * .8 + i;
      m.brasa.material.color.setHex(aceso ? m.cor : 0x3A3238);
      m.g.position.y = ativo ? Math.sin(t * 2) * .05 : 0;
    });

    const mostrar = naOcorrencia && !!estado.doc;
    const mostrarDoc3d = mostrar && variante === 'sala';
    const m = marcas[estado.ativo];
    const destino = variante === 'mesa' ? new THREE.Vector3(-2, 3.4, 0)
      : (m ? m.g.position.clone().multiplyScalar(.62).setY(5.1) : new THREE.Vector3(0, 5.1, 0));
    if (variante === 'sala') {
      const tela = destino.clone().project(cam);
      if (tela.x < 0.12) { destino.x = -destino.x; destino.z = -destino.z; }
    }
    doc.position.lerp(destino, .05);
    doc.material.opacity += ((mostrarDoc3d ? 1 : 0) - doc.material.opacity) * .06;
    doc.visible = doc.material.opacity > .02;
    doc.lookAt(cam.position.x, doc.position.y, cam.position.z);
    luzDoc.position.set(doc.position.x, doc.position.y + .3, doc.position.z);
    luzDoc.intensity += ((mostrarDoc3d ? 3.4 : 0) - luzDoc.intensity) * .06;

    ampulheta.visible = mostrar;
    if (mostrar) {
      const alvoAmp = variante === 'mesa' ? new THREE.Vector3(3.6, 1.1, 1.6)
        : (m ? new THREE.Vector3(m.g.position.x * .72, .3, m.g.position.z * .72) : new THREE.Vector3(2, .3, 0));
      ampulheta.position.lerp(alvoAmp, .06);
      ampulheta.rotation.y = t * .25;
      const f = Math.max(0, Math.min(1, estado.tempoFrac));
      areiaCima.scale.set(f, f, f); areiaCima.position.y = .92 - (1 - f) * .3;
      areiaBaixo.scale.y = Math.max(.1, (1 - f) * 7.5); areiaBaixo.position.y = .06 + (1 - f) * .2;
      fio.visible = f > .02 && f < .99;
      luzAmp.intensity = f < .2 ? 3.5 + Math.sin(t * 12) * 1.5 : 1.5;
      matAreia.color.setHex(f < .2 ? 0xD62828 : 0xE3A21A);
    }

    // sigilo do elemento da ocorrência
    if (estado.doc && estado.doc.elemento && sigilos[estado.doc.elemento]) sigilo.material.map = sigilos[estado.doc.elemento];
    const mostrarSigilo = naOcorrencia && !!m;
    sigilo.material.opacity += ((mostrarSigilo ? .9 : 0) - sigilo.material.opacity) * .05;
    sigilo.visible = sigilo.material.opacity > .02;
    if (m) sigilo.position.lerp(new THREE.Vector3(m.g.position.x, 4.6 + Math.sin(t * 1.1) * .12, m.g.position.z), .05);
    sigilo.lookAt(cam.position.x, sigilo.position.y, cam.position.z);
    sigilo.scale.setScalar(1 + Math.sin(t * 2.2) * .04);

    // ritual: as seis marcas seladas se ligam ao núcleo e abrem a orquídea
    const seladasN = estado.marcas.filter(x => x === true).length;
    const ritual = estado.fase === 'fim' && seladasN >= 6;
    const forca = ritual ? 1 : seladasN / 6;
    esfera.material.opacity += ((.45 + forca * .5) - esfera.material.opacity) * .04;
    esfera.scale.setScalar(1 + forca * .9 + Math.sin(t * 2) * .05);
    esfera.rotation.set(t * .2, t * .3, 0);
    luzNucleo.intensity += ((.6 + forca * 6 + (ritual ? Math.sin(t * 5) * 1.5 : 0)) - luzNucleo.intensity) * .04;
    nucleo.rotation.y = t * (ritual ? .35 : .08);
    petalas.forEach((p, i) => {
      const abrir = ritual ? 1 : 0;
      p.material.opacity += ((abrir ? .85 : 0) - p.material.opacity) * .03;
      const a = i / 6 * Math.PI * 2;
      const raioP = .9 + abrir * 2.1 + Math.sin(t * 1.5 + i) * .06;
      p.position.set(Math.cos(a) * raioP, 1.6 + Math.sin(t + i) * .05, Math.sin(a) * raioP);
      p.scale.set(.34 + abrir * .34, .12, 1.6 + abrir * 1.9);
    });
    feixes.forEach((f, i) => {
      const mm = marcas[i];
      const ligado = mm && estado.marcas[i] === true;
      f.material.opacity += (((ligado ? (ritual ? .8 : .35) : 0)) - f.material.opacity) * .05;
      f.visible = f.material.opacity > .02;
      if (!mm) return;
      const a = mm.g.position.clone().setY(2.9), b = new THREE.Vector3(0, 1.6, 0);
      f.position.copy(a.clone().add(b).multiplyScalar(.5));
      f.scale.y = a.distanceTo(b);
      f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    });

    for (let i = fagulhas.length - 1; i >= 0; i--) {
      const x = fagulhas[i]; x.t += .02;
      x.f.position.lerp(x.alvo, .06); x.f.material.opacity = 1 - x.t;
      if (x.t >= 1) { cena.remove(x.f); fagulhas.splice(i, 1); }
    }

    gl.render(cena, cam);
    if (++quadros === 120) fpsMedio = 120 / ((performance.now() - t0) / 1000);
    requestAnimationFrame(loop);
  }
  function redimensionar() {
    asp = innerWidth / innerHeight;
    cam.left = -D * asp; cam.right = D * asp; cam.top = D; cam.bottom = -D; cam.updateProjectionMatrix();
    gl.setSize(Math.floor(innerWidth / ESCALA), Math.floor(innerHeight / ESCALA), false);
  }
  let ultimaLista = null, ultimaListaFim = null;
  function escalaPara(fase) {
    const alvo = (variante === 'sala' && (fase === 'quadro' || fase === 'fim')) ? 2 : ESCALA_PADRAO;
    if (alvo !== ESCALA) { ESCALA = alvo; redimensionar(); }
  }
  redimensionar();
  addEventListener('resize', () => { redimensionar(); if (ultimaLista) montarQuadro(ultimaLista); if (ultimaListaFim) montarPodio(ultimaListaFim); });
  loop();

  return {
    estado(novo) {
      const antes = estado.doc ? estado.doc.chave : null;
      estado = Object.assign(estado, novo);
      if (estado.doc && estado.doc.chave !== antes) desenharDoc(estado.doc);
    },
    fagulha,
    quadro(l) { ultimaLista = l; montarQuadro(l); },
    podio(l) { ultimaListaFim = l; montarPodio(l); },
    fps: () => fpsMedio,
    destruir() { rodando = false; removeEventListener('resize', redimensionar); try { gl.dispose(); } catch {} raiz.remove(); }
  };
}
/** Devolve null quando o navegador não dá WebGL — quem chama segue sem cena. */
export function criarSala3D(variante: Variante = 'sala'): Sala3D | null {
  try {
    return construir(variante)
  } catch (e) {
    console.warn('cena 3D indisponível:', e)
    return null
  }
}
