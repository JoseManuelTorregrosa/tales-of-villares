'use strict';
// Panel de Tales of Villares. Lee data/panel.json (generado por scripts/build.py) y calcula todo en el navegador.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const fmt = (x, d = 1) => x == null || isNaN(x) ? '—' : x.toLocaleString('es-ES', {maximumFractionDigits: d, minimumFractionDigits: 0});
const avg = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const MIN_FIABLE = 10;
const WINCON = {combat: 'Combate', combat_damage: 'Combate', non_combat_damage: 'Daño sin combate', combo: 'Combo', commander_damage: 'Daño de comandante',
  alternative: 'Victoria alternativa', alt_win: 'Victoria alternativa', poison: 'Veneno', mill: 'Mill', concede: 'Rendición'};
const wincon = w => WINCON[w] || (w ? w.replace(/_/g, ' ') : 'Sin indicar');
const CI = {W: '#F8F1D6', U: '#4FA3E0', B: '#5b5066', R: '#E5553C', G: '#3FA663'};
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fecha = d => d ? `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '—';

let D, S = {anio: 'todo', min: 3};

// ---------- cálculo ----------
function ratings(partidas) { // Elo multijugador: el ganador "gana" a cada rival
  const R = {};
  for (const g of partidas) {
    const w = g.p.filter(s => s[2]).map(s => s[1]), l = g.p.filter(s => !s[2]).map(s => s[1]);
    if (w.length !== 1 || w[0] == null) continue;
    const K = 32 / Math.max(1, l.length);
    for (const m of g.p.map(s => s[1])) if (m != null && R[m] == null) R[m] = 1500;
    for (const x of l) {
      if (x == null) continue;
      const e = 1 / (1 + 10 ** ((R[x] - R[w[0]]) / 400));
      R[w[0]] += K * (1 - e); R[x] -= K * (1 - e);
    }
  }
  return R;
}

function calcula() {
  const G = D.partidas.filter(g => S.anio === 'todo' || g.d.startsWith(S.anio));
  const M = D.mazos.map((m, i) => ({...m, i, g: 0, w: 0, wr: [], mull: [], fun: [], salt: [], el: 0, muertes: 0, dd: 0, dr: 0, tg: 0,
    porRonda: {}, primero: [], wc: {}, meses: {}, vs: {}, verdugos: {}, victimas: {}}));
  const J = D.jugadores.map((j, i) => ({...j, i, g: 0, w: 0, mazos: {}, gana: {}, pierde: {}, con: {}, dmg: {}, el: {}, mull: [], rachaMax: 0, racha: 0}));
  for (const g of G) {
    const n = g.p.length, gan = g.p.findIndex(s => s[2]);
    const primero = {};
    for (const [a, t, x] of g.dt) if (x > 0 && (primero[a] == null || t < primero[a])) primero[a] = t;
    g.p.forEach(([j, m, w, mu], k) => {
      const P = J[j]; P.g++; P.w += w; if (m != null) P.mazos[m] = (P.mazos[m] || 0) + 1;
      if (mu != null) P.mull.push(mu);
      P.racha = w ? P.racha + 1 : 0; P.rachaMax = Math.max(P.rachaMax, P.racha);
      g.p.forEach(([j2, m2], k2) => {
        if (k2 === k) return;
        P.con[j2] = (P.con[j2] || 0) + 1;
        if (w) P.gana[j2] = (P.gana[j2] || 0) + 1;
        if (k2 === gan) P.pierde[j2] = (P.pierde[j2] || 0) + 1;
        if (m != null && m2 != null) { const v = M[m].vs[m2] ||= [0, 0]; v[0]++; v[1] += w; }
      });
      if (m == null) return;
      const X = M[m]; X.g++; X.w += w;
      if (w && g.r) X.wr.push(g.r);
      if (w) X.wc[g.w] = (X.wc[g.w] || 0) + 1;
      if (mu != null) X.mull.push(mu);
      if (g.f != null) X.fun.push(g.f);
      if (g.s != null) X.salt.push(g.s);
      const ym = g.d.slice(0, 7), mm = X.meses[ym] ||= [0, 0]; mm[0]++; mm[1] += w;
      if (g.t) { X.tg++; if (primero[k] != null) X.primero.push(primero[k]); }
    });
    for (const [a, b, x] of g.h) {
      const A = g.p[a], B = g.p[b];
      J[A[0]].dmg[B[0]] = (J[A[0]].dmg[B[0]] || 0) + x;
      if (A[1] != null) M[A[1]].dd += x;
      if (B[1] != null) M[B[1]].dr += x;
    }
    for (const [a, t, x] of g.dt) { const m = g.p[a][1]; if (m != null) M[m].porRonda[t] = (M[m].porRonda[t] || 0) + x; }
    for (const [v, k] of g.e) {
      const V = g.p[v];
      if (V[1] != null) M[V[1]].muertes++;
      if (k >= 0) {
        const K = g.p[k];
        J[K[0]].el[V[0]] = (J[K[0]].el[V[0]] || 0) + 1;
        if (K[1] != null) { M[K[1]].el++; M[K[1]].victimas[V[1]] = (M[K[1]].victimas[V[1]] || 0) + 1; }
        if (V[1] != null && K[1] != null) M[V[1]].verdugos[K[1]] = (M[V[1]].verdugos[K[1]] || 0) + 1;
      }
    }
  }
  const R = ratings(D.partidas);
  M.forEach(m => { m.rating = R[m.i]; m.pct = pct(m.w, m.g); m.ronda = avg(m.wr); });
  J.forEach(j => { j.pct = pct(j.w, j.g); });
  return {G, M, J, R};
}

// ---------- piezas ----------
const ci = s => `<span class="ci" aria-label="Colores ${esc(s || 'incoloro')}">${(s || 'C').split('').map(c => `<i style="background:${CI[c] || '#9a95a8'}"></i>`).join('')}</span>`;
const nomJ = j => esc(D.jugadores[j]?.nombre ?? '?');
function mzLink(m, sub = true) {
  const x = D.mazos[m]; if (!x) return 'Sin mazo';
  const extra = sub ? `<small>${nomJ(x.dueno)} · ${esc(x.cmd || '')}${x.partner ? ' + ' + esc(x.partner) : ''}</small>` : '';
  return `<a class="mz" href="#mazo/${m}">${x.arte ? `<img loading="lazy" src="${esc(x.arte)}" alt="">` : '<img alt="">'}<span>${esc(x.nombre)}${extra}</span></a>`;
}
const fiable = n => n < MIN_FIABLE ? ` <span class="tag warn" data-tip="Con menos de ${MIN_FIABLE} partidas el porcentaje cambia mucho con cada resultado.">pocas partidas</span>` : '';
const barra = (v, max, color = 'var(--c1)') => `<div class="barra"><i style="width:${max ? Math.max(2, 100 * v / max) : 0}%;background:${color}"></i></div>`;

function tabla(id, cols, filas, orden = 0, dir = -1) {
  // cols: [titulo, fn valor para ordenar, fn html, numérica]
  const st = tabla.st[id] ||= {orden, dir};
  const fs = [...filas].sort((a, b) => {
    const x = cols[st.orden][1](a), y = cols[st.orden][1](b);
    return (x > y ? 1 : x < y ? -1 : 0) * st.dir;
  });
  return `<div class="tw"><table data-tabla="${id}"><thead><tr>${cols.map((c, i) => `<th class="${c[3] ? 'n' : ''}" data-col="${i}" aria-sort="${st.orden === i ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}">${c[0]}${st.orden === i ? (st.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
  <tbody>${fs.map(f => `<tr>${cols.map(c => `<td class="${c[3] ? 'n' : ''}">${c[2](f)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
tabla.st = {};

function barras(datos, {alto = 170, color = 'var(--c1)', etiqueta = d => d.x, tip = d => `${d.x}: ${fmt(d.y)}`, ymax} = {}) {
  // Barras verticales con su eje. datos: [{x,y}]
  if (!datos.length) return '<p class="muted small">Sin datos todavía.</p>';
  const W = 640, H = alto, pl = 34, pb = 22, pt = 8, max = ymax ?? Math.max(...datos.map(d => d.y), 1);
  const bw = (W - pl) / datos.length, paso = max === 100 ? 25 : max > 50 ? Math.ceil(max / 4 / 10) * 10 : Math.max(1, Math.ceil(max / 4));
  let ejes = '';
  for (let v = 0; v <= max; v += paso) { const y = H - pb - (H - pb - pt) * v / max; ejes += `<line class="eje" x1="${pl}" x2="${W}" y1="${y}" y2="${y}"/><text x="${pl - 6}" y="${y + 4}" text-anchor="end">${v}</text>`; }
  const salto = Math.ceil(datos.length / 14);
  const bs = datos.map((d, i) => {
    const h = (H - pb - pt) * d.y / max, x = pl + i * bw + Math.min(3, bw * .15), w = Math.max(2, bw - 2 * Math.min(3, bw * .15));
    return `<g data-tip="${esc(tip(d))}"><rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pb - pt}" fill="transparent"/>
      <path d="M${x},${H - pb}V${H - pb - h + Math.min(4, h)}q0,-${Math.min(4, h)} ${Math.min(4, h)},-${Math.min(4, h)}H${x + w - Math.min(4, h)}q${Math.min(4, h)},0 ${Math.min(4, h)},${Math.min(4, h)}V${H - pb}Z" fill="${color}"/>
      ${i % salto === 0 ? `<text x="${pl + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(etiqueta(d))}</text>` : ''}</g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${ejes}${bs}</svg>`;
}

function calor(v, max) { // rampa secuencial azul sobre fondo oscuro
  if (!v) return 'transparent';
  const t = Math.min(1, v / max), a = [36, 44, 74], b = [106, 171, 241];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
}

// ---------- vistas ----------
function vInicio({G, M, J}) {
  if (!G.length) return '<p class="muted">No hay partidas en este periodo.</p>';
  const tg = G.filter(g => g.t).length, rondas = avg(G.filter(g => g.r).map(g => g.r)), mins = avg(G.filter(g => g.min).map(g => g.min));
  const ult = G[G.length - 1].d, hace7 = new Date(new Date(ult) - 6 * 864e5).toISOString().slice(0, 10);
  const semana = G.filter(g => g.d >= hace7);
  const ganS = {}; semana.forEach(g => g.p.forEach(s => { if (s[2]) ganS[s[0]] = (ganS[s[0]] || 0) + 1; }));
  const enRacha = J.filter(j => j.racha >= 2).sort((a, b) => b.racha - a.racha);
  const larga = [...G].sort((a, b) => (b.r || 0) - (a.r || 0))[0];
  const rapida = [...G].filter(g => g.r >= 3 && g.p.some(s => s[2])).sort((a, b) => a.r - b.r)[0];
  const top = M.filter(m => m.g >= Math.max(S.min, MIN_FIABLE)).sort((a, b) => b.pct - a.pct || b.g - a.g).slice(0, 5);
  const wcs = {}; G.forEach(g => { if (g.p.some(s => s[2])) wcs[g.w] = (wcs[g.w] || 0) + 1; });
  const ganador = g => { const s = g.p.find(s => s[2]); return s ? `${nomJ(s[0])} con ${esc(D.mazos[s[1]]?.nombre || 'su mazo')}` : 'sin ganador'; };
  const K = kpisInicio(G, M, J);
  const fila = (t, acc, xs) => `<h3 class="ksec" style="--acc-k:${acc}">${t}</h3><div class="kpis2" style="--acc-k:${acc}">${xs.map(x => `<div class="k2${x.w ? ' ancho' : ''}"${x.tip ? ` data-tip="${esc(x.tip)}"` : ''}><div class="k2-top"><span class="k2-ico">${x.ico}</span><span class="k2-l">${x.l}</span></div><b>${x.v}</b>${x.viz}</div>`).join('')}</div>`;
  return `
  ${fila('Actividad', '#6aabf1', K.actividad)}
  ${fila('Cómo son las partidas', '#f09060', K.partidas)}
  ${fila('Mazos', '#2fcf9f', K.mazos)}
  ${tg < G.length * .5 ? `<p class="aviso" style="margin-top:14px">Solo ${tg} de ${G.length} partidas tienen el daño apuntado durante la partida. Rivalidades, ritmo y eliminaciones salen solo de esas.</p>` : ''}
  <div class="grid2" style="margin-top:16px">
    <div class="card"><h3>La última semana con partidas</h3>
      <p class="muted small">Del ${fecha(hace7)} al ${fecha(ult)}: ${semana.length} partidas.</p>
      ${Object.entries(ganS).sort((a, b) => b[1] - a[1]).map(([j, n]) => `<div style="display:flex;justify-content:space-between;padding:4px 0"><span>${nomJ(j)}</span><span class="muted">${n} ${n > 1 ? 'victorias' : 'victoria'}</span></div>`).join('') || '<p class="muted small">Sin victorias registradas.</p>'}
      ${enRacha.length ? `<h3 style="margin-top:14px">En racha</h3>${enRacha.map(j => `<span class="tag" style="margin:0 6px 6px 0">${esc(j.nombre)}: ${j.racha} seguidas</span>`).join('')}` : ''}
    </div>
    <div class="card"><h3>Los mazos que más ganan</h3><p class="muted small">Con al menos ${Math.max(S.min, MIN_FIABLE)} partidas.</p>
      ${tabla('top', [['Mazo', m => m.nombre, m => mzLink(m.i)], ['Partidas', m => m.g, m => m.g, 1], ['Victorias', m => m.pct, m => `${m.pct} %`, 1]], top, 2)}
    </div>
    <div class="card"><h3>¿En qué ronda se acaba la partida?</h3><p class="muted small">Partidas según la ronda en la que terminaron.</p>
      ${(() => { const c = {}; G.forEach(g => { if (g.r) c[g.r] = (c[g.r] || 0) + 1; }); const xs = Object.keys(c).map(Number); if (!xs.length) return ''; const d = []; for (let r = Math.min(...xs); r <= Math.min(20, Math.max(...xs)); r++) d.push({x: r, y: c[r] || 0}); return barras(d, {tip: d => `Ronda ${d.x}: ${d.y} partidas (${pct(d.y, G.length)} %)`}); })()}
    </div>
    <div class="card"><h3>Cómo se gana</h3>
      ${barrasH(Object.entries(wcs).map(([k, v]) => ({k: wincon(k), v})).sort((a, b) => b.v - a.v), G.length)}
    </div>
    <div class="card"><h3>Récords</h3>
      ${larga ? `<p><b>Partida más larga:</b> ${larga.r} rondas, el ${fecha(larga.d)}. Ganó ${ganador(larga)}.</p>` : ''}
      ${rapida ? `<p><b>Victoria más rápida:</b> ronda ${rapida.r}, el ${fecha(rapida.d)}, de ${ganador(rapida)}.</p>` : ''}
      ${(() => { const j = [...J].sort((a, b) => b.rachaMax - a.rachaMax)[0]; return j?.rachaMax > 1 ? `<p><b>Racha más larga:</b> ${esc(j.nombre)}, ${j.rachaMax} victorias seguidas.</p>` : ''; })()}
    </div>
  </div>`;
}


const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const COLOR = {W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde'};
// minigráficos para los indicadores
const vz = {
  spark(vs) {
    if (vs.length < 2) return '';
    const W = 120, H = 30, mx = Math.max(...vs, 1), pts = vs.map((v, i) => [i * W / (vs.length - 1), H - 2 - (H - 4) * v / mx]);
    const l = pts.map(p => p.map(x => x.toFixed(1)).join(',')).join(' ');
    return `<svg class="kv" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polygon points="0,${H} ${l} ${W},${H}" fill="var(--acc-k)" opacity=".18"/><polyline points="${l}" fill="none" stroke="var(--acc-k)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  },
  bars(vs, hi = -1, labels, cortas) {
    if (!vs.length) return '';
    const mx = Math.max(...vs, 1), cs = cortas || (labels && labels.map(l => String(l).slice(0, 2)));
    return `<div class="kb${cs ? ' lab' : ''}">${vs.map((v, i) => `<span data-tip="${esc(labels ? labels[i] + ': ' + v : String(v))}"><i style="height:${Math.max(4, 100 * v / mx)}%;${i === hi ? 'opacity:1' : ''}"></i>${cs ? `<em>${esc(cs[i])}</em>` : ''}</span>`).join('')}</div>`;
  },
  meter(f) { return `<div class="km"><i style="width:${Math.max(0, Math.min(100, f * 100))}%"></i></div>`; },
  dots(x) { return `<div class="kd">${[1, 2, 3, 4, 5].map(n => `<i class="${x >= n - .25 ? 'on' : x >= n - .75 ? 'mid' : ''}"></i>`).join('')}</div>`; },
  pips(cs) { const mx = Math.max(...cs.map(x => x[1]), .01); return `<div class="kp">${cs.map(([c, f]) => `<span data-tip="${esc(COLOR[c] + ': ' + Math.round(100 * f) + ' %')}"><i style="background:${CI[c]};height:${Math.max(6, 100 * f / mx)}%"></i></span>`).join('')}</div>`; },
};
function kpisInicio(G, M, J) {
  const con = G.filter(g => g.d), dias = {}, sem = [0, 0, 0, 0, 0, 0, 0], mesesC = {};
  con.forEach(g => { dias[g.d] = (dias[g.d] || 0) + 1; sem[new Date(g.d + 'T12:00').getDay()]++; const k = g.d.slice(0, 7); mesesC[k] = (mesesC[k] || 0) + 1; });
  const meses = Object.keys(mesesC).sort(), serie = meses.map(k => mesesC[k]);
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
  const dTop = top(dias);
  const semL = [1, 2, 3, 4, 5, 6, 0], semV = semL.map(d => sem[d]), sHi = semV.indexOf(Math.max(...semV));
  const horas = G.reduce((s, g) => s + (g.min || 0), 0) / 60;
  const horasMes = meses.map(k => G.filter(g => g.d.startsWith(k)).reduce((s, g) => s + (g.min || 0), 0) / 60);
  const tam = [2, 3, 4, 5, 6].map(n => G.filter(g => g.p.length === n).length), tHi = tam.indexOf(Math.max(...tam));
  const tr = G.filter(g => g.t);
  const daño = tr.reduce((s, g) => s + g.h.reduce((x, h) => x + h[2], 0), 0);
  const elim = G.reduce((s, g) => s + g.e.length, 0);
  const mull = G.flatMap(g => g.p.map(s => s[3]).filter(x => x != null));
  const fun = G.map(g => g.f).filter(x => x != null), salt = G.map(g => g.s).filter(x => x != null);
  const ganadas = G.filter(g => g.p.some(s => s[2]));
  const largas = G.filter(g => g.min).sort((a, b) => b.min - a.min)[0];
  const rondas = G.filter(g => g.r).map(g => g.r), rH = []; for (let r = 1; r <= 14; r++) rH.push(rondas.filter(x => x === r).length);
  const durH = [0, 30, 60, 90, 120, 180].map((d, i, xs) => G.filter(g => g.min && g.min >= d && g.min < (xs[i + 1] || 1e9)).length);
  const usados = M.filter(m => m.g), cmds = new Set(usados.map(m => m.cmd).filter(Boolean));
  const br = [1, 2, 3, 4, 5].map(b => usados.filter(m => m.bracket === b).reduce((s, m) => s + m.g, 0)), bHi = br.indexOf(Math.max(...br));
  const col = {}, colW = {}; let seats = 0;
  G.forEach(g => g.p.forEach(s => { seats++; const m = D.mazos[s[1]]; if (!m) return; for (const c of (m.ci || '')) { col[c] = (col[c] || 0) + 1; colW[c] = (colW[c] || 0) + s[2]; } }));
  const WUBRG = 'WUBRG'.split('').filter(c => col[c]);
  const cTop = top(col), cMejor = Object.keys(col).filter(c => col[c] >= 30).sort((a, b) => colW[b] / col[b] - colW[a] / col[a])[0];
  const nCol = [0, 1, 2, 3, 4, 5].map(n => usados.filter(m => (m.ci || '').length === n).length);
  const activos = J.filter(j => j.g && !j.invitado).length;
  const deCmd = ganadas.filter(g => g.w === 'commander_damage').length;
  const conLista = usados.filter(m => m.lista).length;
  const k = (ico, v, l, viz = '', tip = '') => ({ico, v, l, viz, tip});
  return {
    actividad: [
      {...k('🎲', G.length, 'partidas', vz.spark(serie), 'Partidas por mes'), w: 1},
      k('👥', activos, 'jugadores', vz.bars(J.filter(j => j.g && !j.invitado).sort((a, b) => b.g - a.g).slice(0, 12).map(j => j.g), 0), 'Partidas de cada jugador'),
      k('⏱️', horas ? fmt(horas, 0) + ' h' : '—', 'jugando en total', vz.spark(horasMes), 'Horas por mes'),
      k('📅', meses.length ? fmt(con.length / meses.length, 1) : '—', 'partidas al mes', vz.bars(serie.slice(-12), serie.slice(-12).length - 1), `Los últimos ${Math.min(12, meses.length)} meses`),
      k('🔥', dTop ? fecha(dTop[0]) : '—', dTop ? `el día con más partidas (${dTop[1]})` : 'el día con más partidas'),
      k('🗓️', DIAS[semL[sHi]], 'el día que más se juega', vz.bars(semV, sHi, ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'])),
      k('🪑', fmt(avg(G.map(g => g.p.length))), 'jugadores por mesa', vz.bars(tam, tHi, ['2', '3', '4', '5', '6']), 'Partidas según cuántos jugaban'),
    ],
    partidas: [
      {w: 1, ...k('🔄', fmt(avg(rondas)), 'rondas por partida', vz.bars(rH, rH.indexOf(Math.max(...rH)), rH.map((_, i) => i + 1)), 'Partidas según la ronda en la que acabaron')},
      {w: 1, ...k('⌛', (() => { const m = avg(G.filter(g => g.min).map(g => g.min)); return m ? fmt(m, 0) + ' min' : '—'; })(), 'duración media', vz.bars(durH, durH.indexOf(Math.max(...durH)), ['Menos de 30 min', '30 a 60 min', '60 a 90 min', '90 a 120 min', '2 a 3 h', 'Más de 3 h'], ['<30', '60', '90', '2h', '3h', '+3h']))},
      k('🐢', largas ? fmt(largas.min / 60, 1) + ' h' : '—', 'la partida más larga', '', largas ? `El ${fecha(largas.d)}, ${largas.r} rondas` : ''),
      k('⚔️', tr.length ? fmt(daño / tr.length, 0) : '—', 'daño por partida', '', `Sumando el de todos los jugadores, en ${tr.length} partidas con daño apuntado`),
      k('💀', elim, 'eliminaciones', '', 'Deducidas del daño: vida a 0, 21 de comandante o 10 venenos'),
      k('👑', pct(deCmd, ganadas.length) + ' %', 'victorias por daño de comandante', vz.meter(deCmd / Math.max(1, ganadas.length))),
      k('🃏', fmt(avg(mull), 2), 'mulligans por jugador y partida', vz.meter((avg(mull) || 0) / 2), 'La barra llega al final con 2 mulligans'),
      k('😄', fun.length ? fmt(avg(fun)) + ' / 5' : '—', 'diversión media', fun.length ? vz.dots(avg(fun)) : '', `${fun.length} partidas puntuadas`),
      k('🧂', salt.length ? fmt(avg(salt)) + ' / 5' : '—', 'salt medio', salt.length ? vz.dots(avg(salt)) : '', `${salt.length} partidas puntuadas`),
      k('📝', pct(tr.length, G.length) + ' %', 'partidas con daño apuntado', vz.meter(tr.length / Math.max(1, G.length))),
    ],
    mazos: [
      k('📚', usados.length, 'mazos usados'),
      k('🧙', cmds.size, 'comandantes distintos', vz.meter(cmds.size / Math.max(1, usados.length)), 'Comandantes distintos sobre mazos usados'),
      k('🎒', fmt(usados.length / Math.max(1, activos), 1), 'mazos por jugador'),
      k('🔗', conLista, 'mazos con lista de Moxfield', vz.meter(conLista / Math.max(1, usados.length))),
      {w: 1, ...k('🎚️', bHi >= 0 && br[bHi] ? bHi + 1 : '—', 'el bracket más jugado', vz.bars(br, bHi, ['Bracket 1', 'Bracket 2', 'Bracket 3', 'Bracket 4', 'Bracket 5'], ['1', '2', '3', '4', '5']), 'Partidas por bracket indicado')},
      {w: 1, ...k('🎨', cTop ? COLOR[cTop[0]] : '—', 'el color más jugado', vz.pips(WUBRG.map(c => [c, col[c] / Math.max(1, seats)])), 'En cuántos mazos en mesa está cada color')},
      {w: 1, ...k('🏆', cMejor ? COLOR[cMejor] : '—', 'el color que más gana', vz.pips(WUBRG.map(c => [c, colW[c] / col[c]])), cMejor ? `${pct(colW[cMejor], col[cMejor])} % de victorias` : '')},
      k('⚪', nCol[0] + nCol[1], 'mazos de uno o ningún color', vz.bars(nCol, 1, ['incoloro', '1 color', '2 colores', '3 colores', '4 colores', '5 colores'], ['0', '1', '2', '3', '4', '5']), 'Mazos según su número de colores'),
      k('🌈', nCol[5], 'mazos de cinco colores', vz.bars(nCol, 5, ['incoloro', '1 color', '2 colores', '3 colores', '4 colores', '5 colores'], ['0', '1', '2', '3', '4', '5'])),
    ],
  };
}

function barrasH(filas, total, color = 'var(--c1)') {
  if (!filas.length) return '<p class="muted small">Sin datos.</p>';
  const max = Math.max(...filas.map(f => f.v));
  return filas.map(f => `<div data-tip="${esc(f.k)}: ${f.v} (${pct(f.v, total)} %)" style="display:grid;grid-template-columns:160px 1fr 70px;gap:10px;align-items:center;padding:4px 0">
    <span class="small">${esc(f.k)}</span>${barra(f.v, max, color)}<span class="small muted" style="text-align:right">${f.v} · ${pct(f.v, total)} %</span></div>`).join('');
}

let filtroJ = 'todos';
function vMazos({M, J}) {
  const fs = M.filter(m => m.g >= S.min && (filtroJ === 'todos' || m.dueno === +filtroJ) && (!soloLista || m.lista));
  const rapidos = M.filter(m => m.wr.length >= 5).sort((a, b) => a.ronda - b.ronda).slice(0, 4);
  const js = J.filter(j => !j.invitado && M.some(m => m.dueno === j.i && m.g)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  return `<h3>Los que ganan antes</h3><p class="muted small">Ronda media en la que ganan, con al menos 5 victorias.</p>
  <div class="mazos" style="margin-bottom:22px">${rapidos.map(m => `<a class="mc" href="#mazo/${m.i}" style="text-decoration:none;color:inherit"><span class="mc-arte" style="background-image:url('${esc(m.arte || '')}')"></span>
    <span class="mc-cuerpo"><span style="font-size:26px;font-weight:800">Ronda ${fmt(m.ronda)}</span><b>${esc(m.nombre)}</b><span class="muted small">${nomJ(m.dueno)} · ${m.w} victorias</span></span></a>`).join('')}</div>
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
    <label class="muted small" for="fj">Jugador</label><select id="fj" data-filtroj><option value="todos">Todos</option>${js.map(j => `<option value="${j.i}" ${String(j.i) === filtroJ ? 'selected' : ''}>${esc(j.nombre)}</option>`).join('')}</select>
    <label class="chip"><input type="checkbox" data-sololista ${soloLista ? 'checked' : ''}> Solo los que tienen lista</label></div>
  <div class="card">${tabla('mazos', [
    ['Mazo', m => m.nombre, m => mzLink(m.i) + (m.archivado ? ' <span class="tag">archivado</span>' : '')],
    ['Colores', m => m.ci, m => ci(m.ci)],
    ['Partidas', m => m.g, m => m.g, 1],
    ['Victorias', m => m.pct, m => `${m.w} · ${m.pct} %${fiable(m.g)}`, 1],
    ['Gana en la ronda', m => m.ronda ?? 99, m => fmt(m.ronda), 1],
    ['Primer daño', m => avg(m.primero) ?? 99, m => fmt(avg(m.primero)), 1],
    ['Puntuación', m => m.rating ?? 0, m => fmt(m.rating, 0), 1],
    ['Lista', m => m.lista ? 1 : 0, m => m.lista ? `<a class="btn" href="${esc(m.lista)}" target="_blank" rel="noopener">${host(m.lista)}</a>` : '<span class="muted small">—</span>', 1],
  ], fs, 6)}</div>
  <p class="muted small">Puntuación: un Elo calculado con todas las partidas del grupo; sube al ganar, más cuanto más fuertes son los rivales. Primer daño: ronda media en la que hace su primer daño.</p>`;
}

function vMazo(id, {M, G}) {
  const m = M[id]; if (!m) return '<p>Mazo no encontrado.</p>';
  const rival = Object.entries(m.vs).map(([k, v]) => ({k: +k, g: v[0], w: v[1]})).filter(r => r.g >= 2).sort((a, b) => b.g - a.g).slice(0, 12);
  const ronda = Object.entries(m.porRonda).map(([t, x]) => ({x: +t, y: m.tg ? x / m.tg : 0})).filter(d => d.x > 0 && d.x <= 20).sort((a, b) => a.x - b.x);
  const meses = Object.entries(m.meses).sort().map(([k, v]) => ({x: k, y: pct(v[1], v[0]), g: v[0], w: v[1]}));
  const cambios = (D.cambios || []).filter(c => c.mazo === m.pid).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  const antesDespues = cambios.map(c => {
    const mis = G.filter(g => g.p.some(s => s[1] === id));
    const parte = xs => { const w = xs.filter(g => g.p.some(s => s[1] === id && s[2])).length; return [xs.length, w]; };
    const [ga, wa] = parte(mis.filter(g => g.d < c.fecha)), [gd, wd] = parte(mis.filter(g => g.d >= c.fecha));
    return `<tr><td>${fecha(c.fecha)}</td><td>${esc(c.nota || '')}</td><td class="n">${wa}/${ga} · ${pct(wa, ga)} %</td><td class="n">${wd}/${gd} · ${pct(wd, gd)} %${fiable(gd)}</td></tr>`;
  }).join('');
  const lista = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:4px 0">${mzLink(+k)}<span class="muted">${n}</span></div>`).join('') || '<p class="muted small">Sin datos todavía.</p>';
  return `<p><a href="#mazos">← Todos los mazos</a></p>
  <div class="ficha">
    <div>${m.carta ? `<img class="carta" src="${esc(m.carta)}" alt="${esc(m.cmd)}">` : ''}
      <div class="links">${m.url ? `<a class="btn" href="${esc(m.url)}" target="_blank" rel="noopener">Ver en Playgroup</a>` : ''}
      ${m.lista ? `<a class="btn" href="${esc(m.lista)}" target="_blank" rel="noopener">Lista en Moxfield</a>` : ''}</div>
    </div>
    <div>
      <h2 style="margin-top:0">${esc(m.nombre)}</h2>
      <p class="muted">${nomJ(m.dueno)} · ${esc(m.cmd || '')}${m.partner ? ' + ' + esc(m.partner) : ''} · ${ci(m.ci)} ${m.bracket ? ` · Bracket ${m.bracket}` : ''}</p>
      <div class="kpis">
        <div class="kpi"><b>${m.g}</b><span>partidas</span></div>
        <div class="kpi"><b>${m.pct} %</b><span>victorias (${m.w})${fiable(m.g)}</span></div>
        <div class="kpi"><b>${fmt(m.ronda)}</b><span>ronda media al ganar</span></div>
        <div class="kpi"><b>${fmt(avg(m.primero))}</b><span>ronda del primer daño</span></div>
        <div class="kpi"><b>${fmt(m.rating, 0)}</b><span>puntuación</span></div>
        <div class="kpi"><b>${fmt(avg(m.mull))}</b><span>mulligans por partida</span></div>
      </div>
      ${antesDespues ? `<h3 style="margin-top:18px">Antes y después de cada cambio</h3><div class="tw"><table><thead><tr><th>Fecha</th><th>Cambio</th><th class="n">Antes</th><th class="n">Después</th></tr></thead><tbody>${antesDespues}</tbody></table></div>` : ''}
    </div>
  </div>
  <div class="grid2" style="margin-top:16px">
    <div class="card"><h3>Contra quién gana y contra quién pierde</h3><p class="muted small">Victorias de este mazo cuando el otro estaba en la mesa. Los 12 con más partidas juntos (mínimo 2).</p>
      ${tabla('vs' + id, [['Rival', r => D.mazos[r.k].nombre, r => mzLink(r.k)], ['Juntos', r => r.g, r => r.g, 1], ['Gana', r => r.w / r.g, r => `${r.w} · ${pct(r.w, r.g)} %`, 1]], rival, 1)}</div>
    <div class="card"><h3>Daño por ronda</h3><p class="muted small">Daño medio que hace en cada ronda, en las ${m.tg} partidas con daño apuntado.</p>
      ${barras(ronda, {etiqueta: d => d.x, tip: d => `Ronda ${d.x}: ${fmt(d.y)} de daño de media`})}</div>
    <div class="card"><h3>Quién lo elimina</h3>${lista(m.verdugos)}<h3 style="margin-top:14px">A quién elimina</h3>${lista(m.victimas)}</div>
    <div class="card"><h3>Victorias por mes</h3><p class="muted small">Porcentaje de victorias cada mes.</p>
      ${barras(meses, {ymax: 100, color: 'var(--c3)', etiqueta: d => MES[+d.x.slice(5) - 1] + (d.x.slice(5) === '01' ? ' ' + d.x.slice(2, 4) : ''), tip: d => `${MES[+d.x.slice(5) - 1]} ${d.x.slice(0, 4)}: ${d.w} de ${d.g} (${d.y} %)`})}</div>
    <div class="card"><h3>Cómo gana</h3>${barrasH(Object.entries(m.wc).map(([k, v]) => ({k: wincon(k), v})).sort((a, b) => b.v - a.v), m.w, 'var(--c3)')}</div>
  </div>`;
}

function matriz(J, f, total, unidad) {
  const js = J.filter(j => j.g >= Math.max(S.min, 1) && !j.invitado).sort((a, b) => b.g - a.g);
  let max = 0; js.forEach(a => js.forEach(b => { if (a !== b) max = Math.max(max, f(a, b)); }));
  return `<div class="tw"><table class="hm"><thead><tr><th></th>${js.map(b => `<th>${esc(b.nombre)}</th>`).join('')}</tr></thead><tbody>
  ${js.map(a => `<tr><th class="fila">${esc(a.nombre)}</th>${js.map(b => {
    if (a === b) return '<td style="background:var(--s2)"></td>';
    const v = f(a, b), c = calor(v, max);
    return `<td style="background:${c};color:${v / max > .55 ? '#0b0912' : 'var(--t1)'}" data-tip="${esc(total(a, b, v))}">${v ? fmt(v, unidad) : ''}</td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>`;
}


// ---------- jugadores ----------
let soloLista = false, verArch = false;
const host = u => { try { const h = new URL(u).host.replace('www.', ''); return h.startsWith('moxfield') ? 'Moxfield' : h.startsWith('archidekt') ? 'Archidekt' : h; } catch { return 'la lista'; } };
function tarjetaMazo(m) {
  return `<article class="mc">
    <a href="#mazo/${m.i}" class="mc-arte" style="background-image:url('${esc(m.arte || '')}')" aria-label="Ficha de ${esc(m.nombre)}"></a>
    <div class="mc-cuerpo"><b>${esc(m.nombre)}</b>
      <span class="muted small">${esc(m.cmd || 'Comandante sin indicar')}${m.partner ? ' + ' + esc(m.partner) : ''}</span>
      <span class="small" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${ci(m.ci)}${m.bracket ? `<span class="tag">Bracket ${m.bracket}</span>` : ''}${m.archivado ? '<span class="tag">archivado</span>' : ''}
        <span class="muted">${m.g} partidas${m.g ? ` · ${m.pct} %` : ''}</span></span>
      <div class="links" style="margin:6px 0 0">${m.lista ? `<a class="btn prim" href="${esc(m.lista)}" target="_blank" rel="noopener">Ver lista en ${host(m.lista)}</a>` : '<span class="muted small">Sin lista enlazada en Playgroup</span>'}
        <a class="btn" href="#mazo/${m.i}">Estadísticas</a></div></div></article>`;
}
const elims = (J, a, b) => J[a].el[b] || 0;
function vJugadores({J, M}) {
  const js = J.filter(j => !j.invitado && j.g >= Math.max(1, S.min)).sort((a, b) => b.g - a.g);
  const maxG = Math.max(1, ...js.map(j => j.g));
  return `<p class="muted">Haz clic en un jugador para ver sus mazos, con su lista de Moxfield, y sus rivalidades.</p>
  <div class="jugs">${js.map(j => {
    const fav = Object.entries(j.mazos).sort((a, b) => b[1] - a[1])[0];
    const arte = fav ? D.mazos[fav[0]].arte : '';
    const nem = Object.entries(j.pierde).sort((a, b) => b[1] - a[1])[0];
    const nm = M.filter(m => m.dueno === j.i && !m.archivado).length;
    return `<a class="jc" href="#jugador/${j.i}"><span class="jc-arte" style="background-image:url('${esc(arte || '')}')"></span>
      <span class="jc-cuerpo"><b>${esc(j.nombre)}</b>
      <span class="jc-num"><span><strong>${j.g}</strong> partidas</span><span><strong>${j.pct} %</strong> victorias</span><span><strong>${nm}</strong> mazos</span></span>
      <span data-tip="${j.pct} % de victorias">${barra(j.pct, 100, 'var(--c3)')}</span>
      <span class="muted small">${nem ? `Su némesis: ${nomJ(nem[0])}` : ''}</span></span></a>`;
  }).join('')}</div>`;
}
function vJugador(id, {J, M}) {
  const j = J[id]; if (!j) return '<p>Jugador no encontrado.</p>';
  const ms = M.filter(m => m.dueno === id && (verArch || !m.archivado) && (!soloLista || m.lista)).sort((a, b) => !!b.lista - !!a.lista || b.g - a.g);
  const recibe = J.reduce((s, o) => s + (o.el[id] || 0), 0), hace = Object.values(j.el).reduce((s, x) => s + x, 0);
  const rivales = J.filter(o => o.i !== id && !o.invitado && (j.con[o.i] || 0) >= 3).sort((a, b) => (j.con[b.i] || 0) - (j.con[a.i] || 0));
  return `<p><a href="#jugadores">← Todos los jugadores</a></p>
  <h2 style="margin-top:4px">${esc(j.nombre)}</h2>
  <div class="kpis">
    <div class="kpi"><b>${j.g}</b><span>partidas</span></div>
    <div class="kpi"><b>${j.pct} %</b><span>victorias (${j.w})</span></div>
    <div class="kpi"><b>${hace}</b><span>eliminaciones hechas</span></div>
    <div class="kpi"><b>${recibe}</b><span>veces eliminado</span></div>
    <div class="kpi"><b>${j.rachaMax}</b><span>racha máxima</span></div>
    <div class="kpi"><b>${fmt(avg(j.mull))}</b><span>mulligans por partida</span></div>
  </div>
  <h2>Sus mazos</h2>
  <div class="chips"><label class="chip"><input type="checkbox" data-sololista ${soloLista ? 'checked' : ''}> Solo los que tienen lista</label>
  <label class="chip"><input type="checkbox" data-arch ${verArch ? 'checked' : ''}> Mostrar archivados</label></div>
  <div class="mazos" style="margin-top:14px">${ms.map(tarjetaMazo).join('') || '<p class="muted">Ningún mazo cumple el filtro.</p>'}</div>
  <h2>Sus rivales</h2><p class="muted small">Con quien ha jugado al menos 3 partidas. Azul: ${esc(j.nombre)}; naranja: el rival.</p>
  <div class="riv">${rivales.map(o => `<div class="card rv">${duelo(J, j, o, true)}</div>`).join('') || '<p class="muted">Sin datos.</p>'}</div>`;
}

// ---------- rivalidades ----------
function tira(a, b, etiqueta, fa = x => fmt(x, 0)) {
  const t = a + b, pa = t ? 100 * a / t : 50;
  return `<div class="tira" data-tip="${esc(etiqueta)}: ${fa(a)} contra ${fa(b)}"><span class="v">${fa(a)}</span>
    <span class="tb"><i style="width:${pa}%;background:var(--c1)"></i><i style="width:${100 - pa}%;background:var(--c2)"></i></span><span class="v d">${fa(b)}</span><span class="lb">${etiqueta}</span></div>`;
}
function duelo(J, a, b, compacto) {
  const n = a.con[b.i] || 0;
  const dA = (a.dmg[b.i] || 0) / Math.max(1, n), dB = (b.dmg[a.i] || 0) / Math.max(1, n);
  return `<div class="duelo${compacto ? ' compacto' : ''}">
    <div class="duelo-cab"><a href="#jugador/${a.i}" class="pa">${esc(a.nombre)}</a><span class="muted small">${n} partidas juntos</span><a href="#jugador/${b.i}" class="pb">${esc(b.nombre)}</a></div>
    ${tira(a.gana[b.i] || 0, b.gana[a.i] || 0, 'Victorias con el otro en la mesa')}
    ${tira(elims(J, a.i, b.i), elims(J, b.i, a.i), 'Eliminaciones del uno al otro')}
    ${tira(dA, dB, 'Daño por partida al otro', x => fmt(x, 1))}
  </div>`;
}
let caraA = null, caraB = null;
function vRivalidades({J}) {
  const js = J.filter(j => !j.invitado && j.g >= Math.max(1, S.min)).sort((a, b) => b.g - a.g);
  const pares = [];
  js.forEach((a, x) => js.slice(x + 1).forEach(b => {
    const n = a.con[b.i] || 0; if (n < 5) return;
    const e = elims(J, a.i, b.i) + elims(J, b.i, a.i);
    pares.push({a, b, n, e, int: e / n});
  }));
  pares.sort((p, q) => q.e - p.e);
  if (caraA == null && pares[0]) { caraA = pares[0].a.i; caraB = pares[0].b.i; }
  const sel = (v, k) => `<select data-cara="${k}">${js.map(j => `<option value="${j.i}" ${j.i === v ? 'selected' : ''}>${esc(j.nombre)}</option>`).join('')}</select>`;
  const A = J[caraA], B = J[caraB];
  return `<div class="card"><h3>Cara a cara</h3><p class="muted small">Elige dos jugadores. Azul: el de la izquierda; naranja: el de la derecha.</p>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px">${sel(caraA, 'a')}<span class="muted">contra</span>${sel(caraB, 'b')}</div>
    ${A && B && A !== B ? duelo(J, A, B) : '<p class="muted">Elige dos jugadores distintos.</p>'}</div>
  <h2>Las grandes rivalidades</h2><p class="muted small">Las parejas que más se han eliminado entre sí (al menos 5 partidas juntos). Haz clic para verlas cara a cara.</p>
  <div class="riv">${pares.slice(0, 8).map(p => `<button class="card rv" data-par="${p.a.i},${p.b.i}">${duelo(J, p.a, p.b, true)}</button>`).join('')}</div>
  <details class="card" style="margin-top:16px"><summary><b>Ver las tablas completas</b></summary>
    <h3 style="margin-top:14px">Quién gana a quién</h3><p class="muted small">Veces que el de la fila ganó una partida en la que estaba el de la columna.</p>
    ${matriz(J, (a, b) => a.gana[b.i] || 0, (a, b, v) => `${a.nombre} ganó ${v} de las ${a.con[b.i] || 0} partidas que jugó con ${b.nombre}`, 0)}
    <h3 style="margin-top:14px">Quién elimina a quién</h3><p class="muted small">Deducido del daño apuntado: vida a 0, 21 de comandante o 10 venenos.</p>
    ${matriz(J, (a, b) => a.el[b.i] || 0, (a, b, v) => `${a.nombre} eliminó ${v} veces a ${b.nombre}`, 0)}
  </details>`;
}

let mesaSel = new Set();
function vMesa({M, J}) {
  const js = J.filter(j => !j.invitado && Object.keys(j.mazos).length).sort((a, b) => b.g - a.g);
  const cand = j => Object.keys(j.mazos).map(Number).filter(m => !D.mazos[m].archivado && M[m].rating != null && M[m].g >= 3)
    .sort((a, b) => j.mazos[b] - j.mazos[a]).slice(0, 8);
  const sel = js.filter(j => mesaSel.has(j.i));
  let res = '';
  if (sel.length >= 2) {
    const listas = sel.map(cand);
    if (listas.some(l => !l.length)) res = '<p class="muted">Algún jugador elegido no tiene mazos con al menos 3 partidas.</p>';
    else {
      const combos = [];
      const rec = (k, acc) => {
        if (k === listas.length) {
          const p = acc.map(m => 10 ** (M[m].rating / 400)), s = p.reduce((a, b) => a + b, 0), q = p.map(x => x / s);
          const media = 1 / q.length, dev = Math.sqrt(q.reduce((a, x) => a + (x - media) ** 2, 0) / q.length);
          combos.push({m: [...acc], q, dev}); return;
        }
        for (const m of listas[k]) { acc.push(m); rec(k + 1, acc); acc.pop(); if (combos.length > 50000) return; }
      };
      rec(0, []);
      combos.sort((a, b) => a.dev - b.dev);
      const cols = ['var(--c1)', 'var(--c2)', 'var(--c3)', '#d28e05', '#e24d8b', '#9887ef'];
      res = combos.slice(0, 3).map((c, n) => `<div class="card" style="margin-top:12px"><h3>${n === 0 ? 'La mesa más igualada' : 'Alternativa ' + n}</h3>
        <div class="prob" role="img" aria-label="Probabilidades estimadas">${c.q.map((x, i) => `<i style="width:${100 * x}%;background:${cols[i]}" data-tip="${esc(D.mazos[c.m[i]].nombre)}: ${Math.round(100 * x)} %"></i>`).join('')}</div>
        <div class="leyenda">${c.m.map((m, i) => `<span style="--c:${cols[i]}">${nomJ(sel[i].i)}: <a href="#mazo/${m}">${esc(D.mazos[m].nombre)}</a> · ${Math.round(100 * c.q[i])} %</span>`).join('')}</div></div>`).join('');
    }
  }
  return `<p class="muted">Elige quién juega y te propongo qué mazo saca cada uno para que la partida esté lo más igualada posible. Las probabilidades salen de la puntuación de cada mazo, así que son orientativas.</p>
  <div class="chips">${js.map(j => `<label class="chip"><input type="checkbox" data-mesa="${j.i}" ${mesaSel.has(j.i) ? 'checked' : ''}> ${esc(j.nombre)}</label>`).join('')}</div>
  ${res || (sel.length < 2 ? '<p class="muted small" style="margin-top:12px">Elige al menos dos jugadores.</p>' : '')}`;
}

function vRewind() {
  const anios = [...new Set(D.partidas.map(g => g.d.slice(0, 4)))].sort();
  const Y = S.anio !== 'todo' ? S.anio : anios[anios.length - 1];
  const G = D.partidas.filter(g => g.d.startsWith(Y));
  if (!G.length) return '<p class="muted">Sin partidas ese año.</p>';
  const guardado = S.anio; S.anio = Y; const {M, J} = calcula(); S.anio = guardado;
  const minM = Math.max(MIN_FIABLE, Math.round(G.length * .03)), minJ = Math.max(10, Math.round(G.length * .05));
  const pr = [];
  const add = (k, b, p) => b && pr.push(`<div class="premio"><div class="k">${k}</div><b>${b}</b><p>${p}</p></div>`);
  const mz = [...M].filter(m => m.g >= minM).sort((a, b) => b.pct - a.pct || b.w - a.w)[0];
  if (mz) add('Mazo del año', esc(mz.nombre), `${nomJ(mz.dueno)} · ${mz.w} victorias en ${mz.g} partidas (${mz.pct} %)`);
  const jj = [...J].filter(j => j.g >= minJ).sort((a, b) => b.pct - a.pct)[0];
  if (jj) add('Jugador del año', esc(jj.nombre), `${jj.w} victorias en ${jj.g} partidas (${jj.pct} %)`);
  let nem = null; J.forEach(a => Object.entries(a.gana).forEach(([b, n]) => { if (!nem || n > nem.n) nem = {a, b: +b, n}; }));
  if (nem) add('Némesis del año', esc(nem.a.nombre), `Ganó ${nem.n} partidas con ${nomJ(nem.b)} en la mesa`);
  const usado = [...M].sort((a, b) => b.g - a.g)[0];
  if (usado) add('El más jugado', esc(usado.nombre), `${nomJ(usado.dueno)} · ${usado.g} partidas`);
  const ganador = g => { const s = g.p.find(s => s[2]); return s ? `ganó ${nomJ(s[0])} con ${esc(D.mazos[s[1]]?.nombre || 'su mazo')}` : 'sin ganador'; };
  const larga = [...G].sort((a, b) => (b.r || 0) - (a.r || 0) || (b.min || 0) - (a.min || 0))[0];
  if (larga?.r) add('Partida más larga', `${larga.r} rondas`, `El ${fecha(larga.d)}, ${ganador(larga)}`);
  const rap = [...G].filter(g => g.r >= 3 && g.p.some(s => s[2])).sort((a, b) => a.r - b.r)[0];
  if (rap) add('Victoria más rápida', `Ronda ${rap.r}`, `El ${fecha(rap.d)}, ${ganador(rap)}`);
  const div = [...G].filter(g => g.f != null).sort((a, b) => b.f - a.f || b.p.length - a.p.length)[0];
  if (div) add('La partida más divertida', `${fmt(div.f)} de 5`, `El ${fecha(div.d)}, ${ganador(div)}`);
  const sal = [...G].filter(g => g.s != null).sort((a, b) => b.s - a.s || b.p.length - a.p.length)[0];
  if (sal) add('La más salada', `${fmt(sal.s)} de 5`, `El ${fecha(sal.d)}, ${ganador(sal)}`);
  let mata = null; J.forEach(j => { const n = Object.values(j.el).reduce((a, b) => a + b, 0); if (n && (!mata || n > mata.n)) mata = {j, n}; });
  if (mata) add('Matagigantes', esc(mata.j.nombre), `${mata.n} eliminaciones`);
  let golpe = null; G.forEach(g => g.h.forEach(([a, b, x]) => { if (!golpe || x > golpe.x) golpe = {g, a, b, x}; }));
  if (golpe) add('El golpe más duro', `${golpe.x} de daño`, `${nomJ(golpe.g.p[golpe.a][0])} a ${nomJ(golpe.g.p[golpe.b][0])} en una partida, el ${fecha(golpe.g.d)}`);
  const mul = [...J].filter(j => j.mull.length >= minJ).sort((a, b) => avg(b.mull) - avg(a.mull))[0];
  if (mul && avg(mul.mull) > 0) add('Rey del mulligan', esc(mul.nombre), `${fmt(avg(mul.mull), 2)} mulligans por partida`);
  const racha = [...J].sort((a, b) => b.rachaMax - a.rachaMax)[0];
  if (racha?.rachaMax > 1) add('La racha', esc(racha.nombre), `${racha.rachaMax} victorias seguidas`);
  const horas = G.reduce((a, g) => a + (g.min || 0), 0) / 60, rondas = G.reduce((a, g) => a + (g.r || 0), 0);
  return `<h2 style="margin-top:6px">Rewind ${Y}</h2>
  <p class="muted">${anios.length > 1 ? `Elige otro año arriba. ` : ''}Premios con un mínimo de ${minM} partidas por mazo y ${minJ} por jugador.</p>
  <div class="kpis"><div class="kpi"><b>${G.length}</b><span>partidas</span></div><div class="kpi"><b>${fmt(horas, 0)} h</b><span>jugando</span></div>
  <div class="kpi"><b>${rondas}</b><span>rondas</span></div><div class="kpi"><b>${M.filter(m => m.g).length}</b><span>mazos distintos</span></div></div>
  <div class="premios" style="margin-top:16px">${pr.join('')}</div>`;
}


// ---------- marco ----------
function filtros() {
  const anios = [...new Set(D.partidas.map(g => g.d.slice(0, 4)))].filter(Boolean).sort();
  $('#filtros').innerHTML = `<label>Periodo</label><span class="seg">${['todo', ...anios].map(a => `<button data-anio="${a}" class="${S.anio === a ? 'on' : ''}">${a === 'todo' ? 'Todo' : a}</button>`).join('')}</span>
    <label for="min" style="margin-left:10px">Mínimo de partidas</label><input id="min" type="number" min="0" max="50" value="${S.min}" style="width:70px">`;
}

function pinta() {
  const h = location.hash.slice(1) || 'inicio', [v, arg] = h.split('/');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + ({mazo: 'mazos', jugador: 'jugadores', personas: 'jugadores'}[v] || v)));
  filtros();
  const C = calcula();
  const vistas = {inicio: vInicio, mazos: vMazos, mazo: c => vMazo(+arg, c), jugadores: vJugadores, jugador: c => vJugador(+arg, c), personas: vJugadores, rewind: vRewind};
  $('#app').innerHTML = (vistas[v] || vInicio)(C);
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-anio]'); if (b) { S.anio = b.dataset.anio; pinta(); return; }
  const par = e.target.closest('[data-par]');
  if (par && !e.target.closest('a')) { [caraA, caraB] = par.dataset.par.split(',').map(Number); location.hash = 'rivalidades'; pinta(); scrollTo(0, 0); return; }
  const th = e.target.closest('th[data-col]');
  if (th) {
    const id = th.closest('table').dataset.tabla, st = tabla.st[id], c = +th.dataset.col;
    if (st.orden === c) st.dir *= -1; else { st.orden = c; st.dir = -1; }
    pinta();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'min') { S.min = Math.max(0, +e.target.value || 0); pinta(); }
  if (e.target.hasAttribute('data-sololista')) { soloLista = e.target.checked; pinta(); }
  if (e.target.hasAttribute('data-arch')) { verArch = e.target.checked; pinta(); }
  if (e.target.hasAttribute('data-filtroj')) { filtroJ = e.target.value; pinta(); }
  if (e.target.dataset.cara) { if (e.target.dataset.cara === 'a') caraA = +e.target.value; else caraB = +e.target.value; pinta(); }
  if (e.target.dataset.mesa != null) { const i = +e.target.dataset.mesa; e.target.checked ? mesaSel.add(i) : mesaSel.delete(i); pinta(); }
});
const tip = $('#tip');
document.addEventListener('mousemove', e => {
  const t = e.target.closest('[data-tip]');
  if (!t) { tip.style.opacity = 0; return; }
  tip.textContent = t.dataset.tip; tip.style.opacity = 1;
  const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8), y = e.clientY + 16 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 16;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
});
addEventListener('hashchange', () => { pinta(); scrollTo(0, 0); });

fetch('data/panel.json').then(r => r.json()).then(d => {
  D = d;
  $('#sub').textContent = `Panel de Commander · ${d.meta.partidas} partidas`;
  $('#gen').textContent = `Actualizado el ${fecha(d.meta.generado)}.`;
  pinta();
}).catch(() => { $('#app').innerHTML = '<p>No se han podido cargar los datos.</p>'; });
