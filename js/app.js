// YOKOZE Atlas — 横瀬の地形×地質 3D
const mobile = () => innerWidth <= 700;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '—').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const FAMILIES = ['付加体', '変成岩', '堆積岩'];
let GJ, UNITS, TOUR, ELEV, stat = {}, famPct = {}, tot = 0;
let selected = null, hl = null, step = 0, tourOn = false;

const HOME = {center: [139.14, 35.98], zoom: mobile() ? 12.0 : 13.1, pitch: 65, bearing: 172};
const qc = new URLSearchParams(location.search).get('cam');
const cam = qc ? (([lng, lat, zoom, pitch, bearing]) => ({center: [+lng, +lat], zoom: +zoom, pitch: +pitch, bearing: +bearing}))(qc.split(',')) : HOME;

const map = new maplibregl.Map({container: 'map', ...cam, maxPitch: 85, attributionControl: false,
  style: {version: 8, sources: {
    dem: {type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 15, tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png']},
    red: {type: 'raster', tileSize: 256, maxzoom: 14, tiles: ['https://cyberjapandata.gsi.go.jp/xyz/sekishoku/{z}/{x}/{y}.png']}},
   layers: [{id: 'bg', type: 'background', paint: {'background-color': '#dfe6e0'}},
            {id: 'red', type: 'raster', source: 'red'},
            {id: 'shade', type: 'hillshade', source: 'dem', layout: {visibility: 'none'},
             paint: {'hillshade-exaggeration': .7, 'hillshade-shadow-color': '#3a4a44', 'hillshade-highlight-color': '#ffffff', 'hillshade-illumination-direction': 315}}],
   terrain: {source: 'dem', exaggeration: 1.5}}});
map.addControl(new maplibregl.NavigationControl({visualizePitch: true, showZoom: false}), 'top-right');
map.addControl(new maplibregl.ScaleControl({maxWidth: 90, unit: 'metric'}), 'bottom-right');

/* ---------- 地質の表示(濃さ・強調) ---------- */
let baseOp = .72;
function applyPaint() {
  if (!map.getLayer('geo-fill')) return;
  const on = hl ? ['case', hl, baseOp, baseOp * .16] : baseOp;
  map.setPaintProperty('geo-fill', 'fill-opacity', on);
  map.setPaintProperty('geo-hl', 'line-opacity', hl ? ['case', hl, .9, 0] : 0);
}
function setHighlight(h) {           // h: null | {family:[..]} | {kind:[..]} | {symbol:[..]}
  if (!h) hl = null;
  else {
    const syms = Object.keys(stat).filter(s => (h.family && h.family.includes(stat[s].family)) ||
      (h.kind && h.kind.includes(UNITS[s]?.kind)) || (h.symbol && h.symbol.includes(s)));
    hl = ['in', ['get', 'symbol'], ['literal', syms]];
  }
  applyPaint();
  document.querySelectorAll('.row').forEach(r => r.classList.toggle('sel', !!selected && r.dataset.s === selected));
}

/* ---------- パネル ---------- */
function showTab(t) {
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.pane').forEach(p => p.hidden = p.id !== 'pane-' + t);
  if (mobile()) $('#sheet').classList.remove('min');
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
$('#grip').onclick = () => $('#sheet').classList.toggle('min');

/* ---------- ツアー ---------- */
function fly(c, mz) {
  const o = {...c}; if (mobile() && mz) o.zoom = mz;
  map.flyTo({...o, duration: 2600, essential: true, curve: 1.3});
}
function renderStep() {
  const s = TOUR.steps[step];
  $('#tour-card').innerHTML = `<div class="tag">${s.tag}</div><h2>${s.title}</h2>` +
    (s.diagram ? $('#diagram').innerHTML : '') + s.body.map(p => `<p>${p}</p>`).join('') +
    (s.stat ? `<p class="stat">${s.stat}</p>` : '');
  $('#dots').innerHTML = TOUR.steps.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('');
  $('#prev').disabled = step === 0;
  $('#next').textContent = step === TOUR.steps.length - 1 ? '最初へ ⟲' : '次へ ›';
  selected = null; setHighlight(s.highlight);
  fly(s.camera, s.mobileZoom);
  $('#panes').scrollTop = 0;
  history.replaceState(null, '', '#t' + (step + 1));
}
$('#prev').onclick = () => { if (step > 0) { step--; renderStep(); } };
$('#next').onclick = () => { step = (step + 1) % TOUR.steps.length; renderStep(); };
addEventListener('keydown', e => {
  if (e.target.matches('input')) return;
  if (e.key === 'ArrowRight' && $('#pane-tour').hidden === false) $('#next').click();
  if (e.key === 'ArrowLeft' && $('#pane-tour').hidden === false) $('#prev').click();
});

/* ---------- 凡例・詳細 ---------- */
function buildLegend() {
  $('#rows').innerHTML = FAMILIES.map(f =>
    `<h3>${f}<span>${famPct[f].toFixed(0)}%</span></h3>` +
    Object.entries(stat).filter(([, v]) => v.family === f).sort((a, b) => b[1].area - a[1].area).map(([s, v]) =>
      `<button class="row" data-s="${s}"><span class="sw" style="background:${v.color}"></span><span>${esc(UNITS[s].short)}</span><small>${(v.area / tot * 100).toFixed(1)}%</small></button>`).join('')).join('');
  document.querySelectorAll('.row').forEach(r => r.onclick = () => selectUnit(r.dataset.s, {tab: 'detail', fit: false}));
}
function bboxOf(sym) {
  let b = [180, 90, -180, -90];
  const walk = c => typeof c[0] === 'number' ? (b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]) : c.forEach(walk);
  GJ.features.filter(f => f.properties.symbol === sym).forEach(f => walk(f.geometry.coordinates));
  return b;
}
function selectUnit(sym, o = {}) {
  const v = stat[sym], u = UNITS[sym], e = ELEV.unit[sym];
  if (!v) return;
  selected = sym; setHighlight({symbol: [sym]});
  const pct = v.area / tot * 100;
  $('#detail').innerHTML = `
   <div class="head"><span class="sw" style="background:${v.color}"></span><div><h2>${esc(u.short)}</h2><span class="badge">${esc(v.family)}</span></div></div>
   <p>${esc(u.plain)}</p>
   <dl>
    <dt>時代</dt><dd>${esc(u.ma)}<br><span class="small">${esc(v.age_ja)}</span></dd>
    <dt>町内の面積</dt><dd>${v.area.toFixed(2)} km² （町の${pct < .1 ? '0.1%未満' : pct.toFixed(1) + '%'}）<div class="bar"><i style="width:${Math.max(1, pct)}%"></i></div></dd>
    <dt>標高</dt><dd>${e ? `平均 ${e.mean} m ／ ${e.min}〜${e.max} m` : '—'}${e && e.n < 100 ? '<br><span class="small">サンプル数が少なく参考値</span>' : ''}</dd>
   </dl>
   <button class="go" id="go-loc">この岩の分布を地図で見る</button>
   <p class="orig"><i style="background:${v.rgb_gsj}"></i>産総研の区分名: ${esc(v.lithology_ja)}（標準色。この地図は見分けやすく配色を変更）<br>記号 ${esc(sym)} ／ <a href="https://gbank.gsj.jp/seamless/" target="_blank" rel="noopener">シームレス地質図V2</a></p>`;
  $('#go-loc').onclick = () => { const b = bboxOf(sym); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], {padding: mobile() ? {top: 60, bottom: innerHeight * .5, left: 30, right: 30} : {top: 60, bottom: 60, left: 400, right: 60}, pitch: 60, bearing: map.getBearing(), duration: 2200, maxZoom: 14.3}); };
  if (o.tab) showTab(o.tab);
}
$('#clear').onclick = () => { selected = null; setHighlight(null); };
$('#home').onclick = () => { map.flyTo({...HOME, duration: 1600}); };
$('#op').oninput = e => { baseOp = e.target.value / 100; $('#op-o').textContent = e.target.value; applyPaint(); };
$('#ex').oninput = e => { const x = e.target.value / 10; $('#ex-o').textContent = x.toFixed(1) + '×'; map.setTerrain({source: 'dem', exaggeration: x}); };
document.querySelectorAll('#base button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#base button').forEach(x => x.setAttribute('aria-pressed', x === b));
  map.setLayoutProperty('red', 'visibility', b.dataset.b === 'red' ? 'visible' : 'none');
  map.setLayoutProperty('shade', 'visibility', b.dataset.b === 'shade' ? 'visible' : 'none');
});

/* ---------- 起動 ---------- */
$('#go-tour').onclick = () => { $('#intro').classList.add('off'); tourOn = true; showTab('tour'); step = 0; renderStep(); };
$('#go-free').onclick = () => { $('#intro').classList.add('off'); showTab('legend'); };
if (mobile()) $('#sheet').classList.remove('min');
if (new URLSearchParams(location.search).get('intro') === '0') $('#intro').classList.add('off');

function setPad(){ map.setPadding(mobile() ? {top: 24, bottom: Math.round(innerHeight * .46), left: 0, right: 0} : {top: 0, bottom: 14, left: 380, right: 0}); }
map.on('load', async () => {
  setPad(); addEventListener('resize', setPad);
  const j = u => fetch(u).then(r => r.json());
  [GJ, UNITS, TOUR, ELEV] = await Promise.all([j('data/processed/geology.geojson'), j('data/units.json'), j('data/tour.json'), j('data/processed/elevation_by_unit.json')]);
  for (const f of GJ.features) {
    const p = f.properties; const v = stat[p.symbol] ??= {...p, area: 0};
    v.area += p.area_km2; tot += p.area_km2;
  }
  for (const v of Object.values(stat)) famPct[v.family] = (famPct[v.family] || 0) + v.area / tot * 100;
  map.addSource('geo', {type: 'geojson', data: GJ});
  map.addSource('town', {type: 'geojson', data: 'data/processed/town.geojson'});
  map.addLayer({id: 'geo-fill', type: 'fill', source: 'geo', paint: {'fill-color': ['get', 'color'], 'fill-opacity': baseOp}});
  map.addLayer({id: 'geo-line', type: 'line', source: 'geo', paint: {'line-color': '#333', 'line-width': .5, 'line-opacity': .45}});
  map.addLayer({id: 'geo-hl', type: 'line', source: 'geo', paint: {'line-color': '#111', 'line-width': 2, 'line-opacity': 0}});
  map.addLayer({id: 'town-line', type: 'line', source: 'town', paint: {'line-color': '#111', 'line-width': 2, 'line-dasharray': [3, 2]}});
  buildLegend();
  map.on('click', 'geo-fill', e => { if (e.features[0]) selectUnit(e.features[0].properties.symbol, {tab: 'detail'}); });
  map.on('mousemove', e => map.getCanvas().style.cursor = map.queryRenderedFeatures(e.point, {layers: ['geo-fill']}).length ? 'pointer' : '');
  const h = /^#t(\d)$/.exec(location.hash);
  if (h && !qc) { $('#intro').classList.add('off'); step = Math.min(TOUR.steps.length, +h[1]) - 1; showTab('tour'); renderStep(); }
  else if (new URLSearchParams(location.search).get('intro') === '0') { showTab('legend'); }
  else { $('#tour-card').innerHTML = ''; }
  map.once('idle', () => { window.__idle = true; });
});

map.on('error', e => { (window.__err = window.__err || []).push(String(e.error && e.error.message || e.error)); });
