/**
 * panel.js – ranking kiri & detail kota
 */
import { STATE } from './main.js';
import { focusCityOnMap } from './map.js';

export function renderPanel(state, selectedId) {
  if (selectedId) STATE.activeCity = selectedId;
  renderRanking(state);
  if (STATE.activeCity) renderCityDetail(state, STATE.activeCity);
}

export function updatePanelYear(state) {
  renderPanel(state);
}

// ── Ranking list ───────────────────────────────────────────────
function renderRanking(state) {
  const metric = document.getElementById('panelMetric').value;
  const yr = state.year;

  const rows = state.cities.map(city => {
    const yd = (state.yearly[city.id] || []).find(d => d.year === yr);
    return { city, val: yd ? yd[metric] : null };
  }).filter(r => r.val != null)
    .sort((a, b) => b.val - a.val);

  const maxVal = rows.length ? rows[0].val : 1;

  const list = document.getElementById('rankingList');
    list.innerHTML = rows.map(r => {
      const pct = maxVal > 0 ? (r.val / maxVal * 100).toFixed(0) : 0;
      const sel = r.city.id === STATE.activeCity ? ' selected' : '';
      return `
      <div class="rank-item${sel}" data-city="${r.city.id}">
        <span class="rank-dot" style="background:${r.city.color}"></span>
        <div style="flex:1">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="rank-name">${r.city.name}</span>
            <span class="rank-val">${formatVal(r.val, metric)}</span>
          </div>
          <div class="rank-bar"><div class="rank-bar-inner" style="width:${pct}%;background:${r.city.color}"></div></div>
        </div>
      </div>`;
    }).join('');

    list.querySelectorAll('.rank-item').forEach(el => {
      el.addEventListener('click', () => {
        STATE.activeCity = el.dataset.city;
        renderPanel(state, el.dataset.city);
        focusCityOnMap(el.dataset.city);
      });
    });

    document.getElementById('panelTitle').textContent =
      `Ranking ${yr} · ${metricLabel(metric)}`;
  }

// ── City detail ────────────────────────────────────────────────
function renderCityDetail(state, cityId) {
      const city = state.cities.find(c => c.id === cityId);
      const trend = state.trend[cityId];
      const pred = state.prediction[cityId];
      const ws = state.warmspell[cityId];
      const yr = state.year;
      const yd = (state.yearly[cityId] || []).find(d => d.year === yr);
      const enso = state.enso[cityId];

      if (!city) return;

      const detail = document.getElementById('cityDetail');
      detail.classList.remove('hidden');

      const buktiClass = trend?.bukti || 'lemah';
      const buktiLabel = { kuat: 'Kuat', moderat: 'Moderat', lemah: 'Lemah' }[buktiClass] || '—';

      const dot = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${city.color}"></span>`;

      detail.innerHTML = `
    <h3>${dot} ${city.name}</h3>

    ${yd ? `
    <div class="callout info">
      <strong>${yr}</strong> — ${yd.n_extreme} hari ekstrem (${yd.pct_extreme.toFixed(1)}%)<br>
      Tmax rata-rata <strong>${yd.tmax_mean.toFixed(2)} °C</strong> · puncak <strong>${yd.tmax_peak.toFixed(1)} °C</strong>
    </div>` : ''}

    <div class="stat-row"><span class="label">Provinsi</span><span class="val">${city.province}</span></div>
    <div class="stat-row"><span class="label">Tipe</span><span class="val">${city.geo_type}</span></div>
    <div class="stat-row"><span class="label">Elevasi</span><span class="val">${city.elevation_m} m</span></div>
    <div class="stat-row"><span class="label">Ambang p95</span><span class="val">${city.threshold_c} °C</span></div>

    ${trend ? `
    <div class="section-label">Tren 1991–2025</div>
    <div class="stat-row"><span class="label">Sen's slope</span>
      <span class="val">${trend.tmax_mean?.sen_per_dekade != null ? trend.tmax_mean.sen_per_dekade.toFixed(3) + ' °C/dek' : '—'}</span></div>
    <div class="stat-row"><span class="label">Bukti MK</span>
      <span class="val ev-badge ${buktiClass}">${buktiLabel}</span></div>
    <div class="stat-row"><span class="label">Proyeksi 2035</span>
      <span class="val">${trend.proyeksi_2035_c != null ? trend.proyeksi_2035_c.toFixed(2) + ' °C' : '—'}</span></div>
    ` : ''}

    ${enso?.phase_pct ? `
    <div class="callout note">
      El Niño <strong>${enso.phase_pct['El Nino']?.toFixed(1)}%</strong> ·
      Netral <strong>${enso.phase_pct['Netral']?.toFixed(1)}%</strong> ·
      La Niña <strong>${enso.phase_pct['La Nina']?.toFixed(1)}%</strong><br>
      <span style="font-size:11px;opacity:.7">% hari ekstrem per fase</span>
    </div>` : ''}

    ${pred ? `
    <div class="callout ${pred.uji_f1 >= 0.7 ? 'good' : 'warn'}">
      F1 logreg <strong>${(pred.uji_f1 * 100).toFixed(0)}%</strong>
      · persistence <strong>${(pred.uji_f1_persistence * 100).toFixed(0)}%</strong>
    </div>` : ''}

    ${ws ? `
    <div class="stat-row"><span class="label">Warm spell 1991–2025</span><span class="val">${ws.n_spells} event</span></div>
    <div class="stat-row"><span class="label">Terpanjang</span><span class="val">${ws.max_days} hari</span></div>
    ` : ''}

    ${city.kalender_waspada ? `
    <div class="callout warn">
      Waspada <strong>${city.kalender_waspada}</strong><br>
      ${city.naik_el_nino ? `<span style="font-size:11px">${city.naik_el_nino}</span>` : ''}
    </div>` : ''}
  `;
    }

// ── Helpers ────────────────────────────────────────────────────
function formatVal(v, metric) {
      if (v == null) return '—';
      if (metric === 'pct_extreme') return v.toFixed(1) + '%';
      if (metric === 'n_extreme') return v + ' hr';
      return v.toFixed(2) + '°';
    }

function metricLabel(m) {
      return {
        pct_extreme: '% Ekstrem',
        tmax_mean: 'Tmax Rata-rata',
        tmax_peak: 'Tmax Puncak',
        n_extreme: 'Hari Ekstrem',
      }[m] || m;
    }

document.getElementById('panelMetric').addEventListener('change', () => {
      renderPanel(STATE);
    });
