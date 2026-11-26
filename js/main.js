/**
 * main.js – state, tab routing, data load
 */
import { initMap, renderMap, updateMapYear, invalidateMap } from './map.js';
import { renderPanel, updatePanelYear } from './panel.js';
import { renderAllCharts } from './charts.js';
import { initSlider } from './slider.js';

export const STATE = {
  cities: [], yearly: {}, enso: {}, trend: {},
  projection: {}, prediction: {}, warmspell: {},
  year: 2000, activeCity: null, activeTab: 'peta',
};

async function loadJSON(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${path}`);
  return r.json();
}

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

    const meta = document.getElementById('headerMeta');
    const years = Object.values(yearly).flat().map(d => d.year);
    const minY = Math.min(...years), maxY = Math.max(...years);
    meta.innerHTML = `
      <span class="pill pill-year">${minY}–${maxY}</span>
      <span class="pill">${cities.length} Kota</span>
      <span class="pill">p95</span>
    `;

    initMap(STATE);
    renderMap(STATE);
    renderPanel(STATE);
    initSlider(STATE);
    renderAllCharts(STATE);

    routeTab('peta');

  } catch (err) {
    console.error(err);
    document.getElementById('headerMeta').innerHTML =
      `<span class="pill" style="color:var(--accent)">Gagal memuat data: ${err.message}</span>`;
  }
}

// ── Tab routing ────────────────────────────────────────────────
function routeTab(tab) {
  STATE.activeTab = tab;

  // tab buttons
  document.querySelectorAll('.tab-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab));

  // peta tab: show map fully, hide overlay, show slider + legend
  const overlay = document.getElementById('contentOverlay');
  const slider = document.getElementById('sliderBar');
  const legend = document.getElementById('mapLegend');
  const panel = document.getElementById('sidePanel');
  const mapEl = document.getElementById('map');
  const isPeta = tab === 'peta';

  overlay.classList.toggle('hidden', isPeta);
  slider.style.display = isPeta ? 'flex' : 'none';
  if (legend) legend.style.display = isPeta ? 'block' : 'none';

  // dim map when overlay active
  mapEl.style.opacity = isPeta ? '1' : '0.16';

  // extend side panel to bottom when slider is hidden
  if (panel) {
    panel.style.bottom = isPeta
      ? 'calc(var(--slider-h) + 24px)'
      : '12px';
  }

  // show correct inner tab panel
  if (!isPeta) {
    document.querySelectorAll('.tab-panel').forEach(p =>
      p.classList.toggle('active', p.id === `tab-${tab}`));
  }

  // force map resize after transition
  setTimeout(() => {
    invalidateMap();
  }, 450);
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => routeTab(btn.dataset.tab));
});

export function onYearChange(year) {
  STATE.year = year;
  document.getElementById('sliderLabel').textContent = year;
  updateMapYear(STATE);
  updatePanelYear(STATE);
}

export function showToast(msg, ms = 2200) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), ms);
}

bootstrap();
