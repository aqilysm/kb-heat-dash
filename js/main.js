/**
 * main.js – inisialisasi, state global, routing tab, load data
 */
import { initMap, renderMap, updateMapYear } from './map.js';
import { renderPanel, updatePanelYear }       from './panel.js';
import { renderAllCharts }                     from './charts.js';
import { initSlider }                          from './slider.js';

// ── State global ─────────────────────────────────────────────
export const STATE = {
  cities:     [],
  yearly:     {},
  enso:       {},
  trend:      {},
  projection: {},
  prediction: {},
  warmspell:  {},
  year:       2000,
  activeCity: null,
  activeTab:  'peta',
};

// ── Fetch helpers ─────────────────────────────────────────────
async function loadJSON(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${path}`);
  return r.json();
}

// ── Bootstrap ─────────────────────────────────────────────────
async function bootstrap() {
  try {
    const [cities, yearly, enso, trend, projection, prediction, warmspell] =
      await Promise.all([
        loadJSON('data/cities.json'),
        loadJSON('data/yearly.json'),
        loadJSON('data/enso.json'),
        loadJSON('data/trend.json'),
        loadJSON('data/projection.json'),
        loadJSON('data/prediction.json'),
        loadJSON('data/warmspell.json'),
      ]);

    Object.assign(STATE, { cities, yearly, enso, trend, projection, prediction, warmspell });

    // header pills
    const meta = document.getElementById('headerMeta');
    const years = Object.values(yearly).flat().map(d => d.year);
    const minY = Math.min(...years), maxY = Math.max(...years);
    meta.innerHTML = `
      <span class="pill pill-year">${minY}–${maxY}</span>
      <span class="pill">${cities.length} Kota</span>
      <span class="pill">p95 Ambang</span>
    `;

    // initial render
    initMap(STATE);
    renderMap(STATE);
    renderPanel(STATE);
    initSlider(STATE);
    renderAllCharts(STATE);

    // hide slider for non-peta tabs
    updateSliderVisibility('peta');

  } catch (err) {
    console.error(err);
    document.getElementById('headerMeta').innerHTML =
      `<span class="pill" style="color:var(--red)">Gagal memuat data: ${err.message}</span>`;
  }
}

// ── Tab routing ───────────────────────────────────────────────
function routeTab(tab) {
  STATE.activeTab = tab;

  document.querySelectorAll('.tab-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab));

  document.querySelectorAll('.tab-panel').forEach(p =>
    p.classList.toggle('active', p.id === `tab-${tab}`));

  updateSliderVisibility(tab);
}

function updateSliderVisibility(tab) {
  const sliderBar = document.getElementById('sliderBar');
  sliderBar.style.display = (tab === 'peta') ? 'flex' : 'none';
}

// ── Event wiring ──────────────────────────────────────────────
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => routeTab(btn.dataset.tab));
});

// ── Year change propagation ───────────────────────────────────
export function onYearChange(year) {
  STATE.year = year;
  document.getElementById('sliderLabel').textContent = year;
  updateMapYear(STATE);
  updatePanelYear(STATE);
}

// ── Toast utility ─────────────────────────────────────────────
export function showToast(msg, ms = 2500) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), ms);
}

bootstrap();

