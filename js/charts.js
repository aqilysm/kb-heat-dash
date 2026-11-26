/**
 * charts.js – semua Chart.js: tren, ENSO, proyeksi, prediksi, warmspell
 */

const MONTHS = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

Chart.defaults.color = '#a1a1aa';
Chart.defaults.borderColor = 'rgba(255,255,255,0.08)';
Chart.defaults.font.family = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif";
Chart.defaults.font.size   = 12;

const instances = {};

function mkChart(id, cfg) {
  if (instances[id]) instances[id].destroy();
  const canvas = document.getElementById(id);
  if (!canvas) return;
  instances[id] = new Chart(canvas, cfg);
  return instances[id];
}

// ── Entry point ───────────────────────────────────────────────
export function renderAllCharts(state) {
  chartTmaxTren(state);
  chartExtremeDays(state);
  chartSens(state);
  chartPval(state);
  evidenceGrid(state);

  chartEnsoPhase(state);
  buildEnsoHeatmapTabs(state);
  chartEnsoModel(state);

  buildProjTabs(state);
  chartAnomalyAll(state);
  backtestGrid(state);

  chartModelMetrics(state);
  chartPrAuc(state);
  predCards(state);

  chartWarmSpell(state);
  chartSpellDist(state);
  spellTimeline(state);
}

// ══════════════════════════════════════════════════════════════
// TREN TAB
// ══════════════════════════════════════════════════════════════
function chartTmaxTren(state) {
  const labels = Array.from(new Set(
    Object.values(state.yearly).flat().map(d => d.year)
  )).sort((a, b) => a - b);

  const datasets = state.cities.map(city => ({
    label:       city.name,
    data:        labels.map(yr => {
      const d = (state.yearly[city.id] || []).find(x => x.year === yr);
      return d ? d.tmax_mean : null;
    }),
    borderColor: city.color,
    backgroundColor: city.color + '22',
    tension:     0.3,
    pointRadius: 2,
    spanGaps:    true,
  }));

  mkChart('chartTmaxTren', {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' },
        tooltip: { mode: 'index', intersect: false } },
      scales: {
        x: { ticks: { maxTicksLimit: 12 } },
        y: { title: { display: true, text: 'Tmax rata-rata (°C)' } },
      },
    },
  });
}

function chartExtremeDays(state) {
  const labels = Array.from(new Set(
    Object.values(state.yearly).flat().map(d => d.year)
  )).sort((a, b) => a - b);

  const datasets = state.cities.map(city => ({
    label:       city.name,
    data:        labels.map(yr => {
      const d = (state.yearly[city.id] || []).find(x => x.year === yr);
      return d ? d.n_extreme : null;
    }),
    borderColor: city.color,
    backgroundColor: city.color + '33',
    fill:        true,
    tension:     0.3,
    pointRadius: 2,
    spanGaps:    true,
  }));

  mkChart('chartExtremeDays', {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' },
        tooltip: { mode: 'index', intersect: false } },
      scales: {
        x: { ticks: { maxTicksLimit: 12 } },
        y: { title: { display: true, text: 'Jumlah hari ekstrem' }, beginAtZero: true },
      },
    },
  });
}

function chartSens(state) {
  const cities = state.cities;
  const vals   = cities.map(c => {
    const t = state.trend[c.id];
    return t?.tmax_mean?.sen_per_dekade != null ? t.tmax_mean.sen_per_dekade : 0;
  });

  mkChart('chartSens', {
    type: 'bar',
    data: {
      labels:   cities.map(c => c.name),
      datasets: [{
        label:           "Sen's Slope (°C/dekade)",
        data:            vals,
        backgroundColor: cities.map(c => c.color + 'cc'),
        borderColor:     cities.map(c => c.color),
        borderWidth: 1,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { title: { display: true, text: '°C/dekade' } } },
    },
  });
}

function chartPval(state) {
  const cities = state.cities;
  const vals   = cities.map(c => state.trend[c.id]?.tmax_mean?.p_holm ?? 1);
  const colors = vals.map(v => v < 0.05 ? '#3fb95099' : '#8b949e55');

  mkChart('chartPval', {
    type: 'bar',
    data: {
      labels:   cities.map(c => c.name),
      datasets: [{
        label:           'p Holm (Tmax)',
        data:            vals,
        backgroundColor: colors,
        borderColor:     colors.map(c => c.replace('55','99').replace('99','ff')),
        borderWidth: 1,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        annotation: {},
      },
      scales: {
        y: { max: 1, title: { display: true, text: 'p-value (Holm)' },
          ticks: { callback: v => v.toFixed(2) } },
      },
    },
  });

  // draw α=0.05 reference line manually via afterDraw
  const chart = instances['chartPval'];
  if (chart) {
    const origDraw = chart.draw.bind(chart);
    chart.draw = function (...args) {
      origDraw(...args);
      const ctx = chart.ctx;
      const yScale = chart.scales.y;
      const y05 = yScale.getPixelForValue(0.05);
      ctx.save();
      ctx.strokeStyle = '#f8514988';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(chart.chartArea.left, y05);
      ctx.lineTo(chart.chartArea.right, y05);
      ctx.stroke();
      ctx.restore();
    };
    chart.draw();
  }
}

function evidenceGrid(state) {
  const grid = document.getElementById('evidenceGrid');
  if (!grid) return;

  const buktiLabel = { kuat: 'Kuat', moderat: 'Moderat', lemah: 'Lemah' };

  grid.innerHTML = state.cities.map(city => {
    const t  = state.trend[city.id];
    const bk = t?.bukti || 'lemah';
    const ols = t?.ols_slope_c_per_dekade;
    const r2  = t?.r2;
    const p35 = t?.proyeksi_2035_c;
    const bas = t?.baseline_c;
    return `
      <div class="ev-card">
        <h4>
          <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${city.color}"></span>
          ${city.name}
          <span class="ev-badge ${bk}">${buktiLabel[bk]}</span>
        </h4>
        ${ols != null ? `<div class="ev-row">OLS slope: <strong>${ols.toFixed(3)} °C/dek</strong></div>` : ''}
        ${r2  != null ? `<div class="ev-row">R²: <strong>${r2.toFixed(3)}</strong></div>` : ''}
        ${bas != null && p35 != null ? `<div class="ev-row">Baseline→2035: <strong>${bas.toFixed(2)} → ${p35.toFixed(2)} °C</strong></div>` : ''}
        ${t?.tmax_mean?.signifikan != null ? `<div class="ev-row">Tmax MK sig: <strong>${t.tmax_mean.signifikan ? 'Ya' : 'Tidak'}</strong></div>` : ''}
        ${t?.n_extreme?.signifikan != null ? `<div class="ev-row">N-ekstrem MK sig: <strong>${t.n_extreme.signifikan ? 'Ya' : 'Tidak'}</strong></div>` : ''}
      </div>
    `;
  }).join('');
}

// ══════════════════════════════════════════════════════════════
// ENSO TAB
// ══════════════════════════════════════════════════════════════
function chartEnsoPhase(state) {
  const phases = ['El Nino', 'Netral', 'La Nina'];
  const phaseColors = ['#f85149cc', '#8b949ecc', '#58a6ffcc'];
  const labels = state.cities.map(c => c.name);

  const datasets = phases.map((ph, i) => ({
    label:           ph === 'El Nino' ? 'El Niño' : ph === 'La Nina' ? 'La Niña' : ph,
    data:            state.cities.map(c => state.enso[c.id]?.phase_pct?.[ph] ?? 0),
    backgroundColor: phaseColors[i],
    borderRadius:    4,
  }));

  mkChart('chartEnsoPhase', {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' } },
      scales: {
        x: { stacked: false },
        y: { title: { display: true, text: '% hari ekstrem' }, beginAtZero: true },
      },
    },
  });
}

function buildEnsoHeatmapTabs(state) {
  const wrap = document.getElementById('cityTabsEnso');
  if (!wrap) return;
  wrap.innerHTML = '';

  state.cities.forEach((city, i) => {
    const btn = document.createElement('button');
    btn.className = 'city-tab-btn' + (i === 0 ? ' active' : '');
    btn.textContent = city.name;
    btn.style.background = i === 0 ? city.color : '';
    btn.addEventListener('click', () => {
      wrap.querySelectorAll('.city-tab-btn').forEach((b, j) => {
        b.classList.toggle('active', j === i);
        b.style.background = j === i ? state.cities[j].color : '';
      });
      renderHeatmap(state, city.id);
    });
    wrap.appendChild(btn);
  });

  renderHeatmap(state, state.cities[0]?.id);
}

function renderHeatmap(state, cityId) {
  const container = document.getElementById('heatmapWrap');
  if (!container) return;

  const monthly = state.enso[cityId]?.monthly || [];
  if (!monthly.length) { container.innerHTML = '<p style="color:var(--text2);padding:12px">Tidak ada data.</p>'; return; }

  const phases = [
    { key: 'el_nino', label: 'El Niño', baseColor: '#f85149' },
    { key: 'netral',  label: 'Netral',  baseColor: '#8b949e' },
    { key: 'la_nina', label: 'La Niña', baseColor: '#58a6ff' },
  ];

  // find max for each phase
  const maxByPhase = {};
  phases.forEach(ph => {
    maxByPhase[ph.key] = Math.max(...monthly.map(m => m[ph.key] || 0), 0.01);
  });

  const headers = ['Fase', ...MONTHS].map((h, i) => `<th>${h}</th>`).join('');

  const rows = phases.map(ph => {
    const cells = monthly.map(m => {
      const v    = m[ph.key] || 0;
      const intens = v / maxByPhase[ph.key];
      const alpha  = 0.1 + intens * 0.85;
      const sig    = m.p_holm != null && m.p_holm < 0.05 ? ' title="Signifikan (p<0.05)"' : '';
      return `<td class="hm-cell" style="background:${ph.baseColor}${Math.round(alpha*255).toString(16).padStart(2,'0')}"${sig}>
        ${v.toFixed(1)}${m.p_holm != null && m.p_holm < 0.05 ? '<sup>*</sup>' : ''}
      </td>`;
    }).join('');
    return `<tr><td class="phase-label">${ph.label}</td>${cells}</tr>`;
  }).join('');

  container.innerHTML = `
    <table class="heatmap-table">
      <thead><tr>${headers}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="font-size:11px;color:var(--text2);margin-top:6px">* p Holm &lt; 0.05 (signifikan)</p>
  `;
}

function chartEnsoModel(state) {
  const terms  = ['El Nino vs Netral', 'La Nina vs Netral', 'tren_per_tahun'];
  const labels = state.cities.map(c => c.name);
  const colors = { 'El Nino vs Netral': '#f85149', 'La Nina vs Netral': '#58a6ff', 'tren_per_tahun': '#3fb950' };
  const dispLabels = { 'El Nino vs Netral': 'El Niño vs Netral', 'La Nina vs Netral': 'La Niña vs Netral', 'tren_per_tahun': 'Tren/tahun' };

  const datasets = terms.map(term => ({
    label:           dispLabels[term],
    data:            state.cities.map(c => state.enso[c.id]?.son_model?.[term]?.koef ?? null),
    backgroundColor: colors[term] + 'aa',
    borderColor:     colors[term],
    borderWidth:     1,
    borderRadius:    4,
  }));

  mkChart('chartEnsoModel', {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' },
        tooltip: {
          callbacks: {
            afterLabel(ctx) {
              const city  = state.cities[ctx.dataIndex];
              const term  = terms[ctx.datasetIndex];
              const item  = state.enso[city?.id]?.son_model?.[term];
              if (!item) return '';
              return `  p = ${item.p.toExponential(2)}`;
            }
          }
        }
      },
      scales: {
        y: { title: { display: true, text: 'Koefisien (poin %)' } },
      },
    },
  });
}

// ══════════════════════════════════════════════════════════════
// PROYEKSI TAB
// ══════════════════════════════════════════════════════════════
let activeProjCity = null;

function buildProjTabs(state) {
  const tabs = document.getElementById('projCityTabs');
  if (!tabs) return;
  tabs.innerHTML = '';

  state.cities.forEach((city, i) => {
    const btn = document.createElement('button');
    btn.className = 'proj-tab-btn' + (i === 0 ? ' active' : '');
    btn.textContent = city.name;
    btn.style.background = i === 0 ? city.color : '';
    btn.style.color       = i === 0 ? '#000'    : '';
    btn.addEventListener('click', () => {
      tabs.querySelectorAll('.proj-tab-btn').forEach((b, j) => {
        b.classList.toggle('active', j === i);
        b.style.background = j === i ? state.cities[j].color : '';
        b.style.color      = j === i ? '#000' : '';
      });
      activeProjCity = city.id;
      chartProyeksiCity(state, city.id);
    });
    tabs.appendChild(btn);
  });

  activeProjCity = state.cities[0]?.id;
  chartProyeksiCity(state, activeProjCity);
}

function chartProyeksiCity(state, cityId) {
  const city = state.cities.find(c => c.id === cityId);
  const proj = state.projection[cityId]?.proyeksi || [];

  // historical data
  const hist = (state.yearly[cityId] || []).filter(d => d.year <= 2025);

  const histLabels = hist.map(d => d.year);
  const projLabels = proj.map(d => d.year);
  const allLabels  = [...new Set([...histLabels, ...projLabels])].sort((a,b)=>a-b);

  const histVals   = allLabels.map(y => hist.find(d => d.year === y)?.tmax_mean ?? null);
  const yhatVals   = allLabels.map(y => proj.find(d => d.year === y)?.yhat ?? null);
  const loVals     = allLabels.map(y => proj.find(d => d.year === y)?.pred_lo ?? null);
  const hiVals     = allLabels.map(y => proj.find(d => d.year === y)?.pred_hi ?? null);
  const trendLoVals= allLabels.map(y => proj.find(d => d.year === y)?.tren_lo ?? null);
  const trendHiVals= allLabels.map(y => proj.find(d => d.year === y)?.tren_hi ?? null);

  const color = city?.color || '#f78166';

  mkChart('chartProyeksi', {
    type: 'line',
    data: {
      labels: allLabels,
      datasets: [
        {
          label: 'Historis (Tmax rata-rata)',
          data: histVals, borderColor: color, backgroundColor: color+'22',
          tension: 0.3, pointRadius: 2, spanGaps: true,
        },
        {
          label: 'Proyeksi (ŷ)',
          data: yhatVals, borderColor: color, borderDash: [6,3],
          tension: 0.3, pointRadius: 3, spanGaps: true,
          backgroundColor: color+'11',
        },
        {
          label: 'Pita tren 95%',
          data: trendHiVals, borderColor: 'transparent',
          backgroundColor: color+'33', fill: '+1', tension: 0.3, pointRadius: 0, spanGaps: true,
        },
        {
          label: '_trendlo',
          data: trendLoVals, borderColor: 'transparent',
          backgroundColor: color+'33', fill: false, tension: 0.3, pointRadius: 0, spanGaps: true,
          hidden: false,
        },
        {
          label: 'Pita prediksi 95%',
          data: hiVals, borderColor: color+'66', borderDash: [2,2],
          fill: '+1', backgroundColor: color+'11', tension: 0.3, pointRadius: 0, spanGaps: true,
        },
        {
          label: '_predlo',
          data: loVals, borderColor: color+'66', borderDash: [2,2],
          fill: false, tension: 0.3, pointRadius: 0, spanGaps: true,
          hidden: false,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { filter: item => !item.text.startsWith('_') },
        },
        tooltip: { mode: 'index', intersect: false },
      },
      scales: {
        x: { ticks: { maxTicksLimit: 14 } },
        y: { title: { display: true, text: 'Tmax (°C)' } },
      },
    },
  });
}

function chartAnomalyAll(state) {
  const labels = state.cities.map(c => c.name);
  const data   = state.cities.map(c => {
    const proj = state.projection[c.id]?.proyeksi || [];
    // anomaly of last projected year (2035)
    const last = proj[proj.length - 1];
    return last?.anom ?? null;
  });

  mkChart('chartAnomalyAll', {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Anomali 2035 vs baseline (°C)',
        data,
        backgroundColor: state.cities.map(c => c.color + 'cc'),
        borderColor:     state.cities.map(c => c.color),
        borderWidth: 1, borderRadius: 4,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { title: { display: true, text: 'Anomali (°C)' } } },
    },
  });
}

function backtestGrid(state) {
  const grid = document.getElementById('backtestGrid');
  if (!grid) return;

  grid.innerHTML = state.cities.map(city => {
    const bt = state.projection[city.id]?.backtest;
    if (!bt) return '';
    const cov = bt.cakupan_95 != null ? (bt.cakupan_95 * 100).toFixed(0) + '%' : '—';
    const ok  = bt.cakupan_95 != null && bt.cakupan_95 >= 0.8;
    return `
      <div class="bt-card">
        <h4 style="color:${city.color}">${city.name}</h4>
        <div class="bt-row">Latih: <strong>${bt.tahun_latih}</strong></div>
        <div class="bt-row">Uji: <strong>${bt.tahun_uji}</strong></div>
        <div class="bt-row">Cakupan 95%: <strong style="color:${ok ? 'var(--green)' : 'var(--red)'}">${cov}</strong></div>
        <div class="bt-row">MAE tren: <strong>${bt.mae_tren?.toFixed(3)} °C</strong></div>
        <div class="bt-row">MAE rata-rata: <strong>${bt.mae_rata2?.toFixed(3)} °C</strong></div>
      </div>
    `;
  }).join('');
}

// ══════════════════════════════════════════════════════════════
// PREDIKSI TAB
// ══════════════════════════════════════════════════════════════
function chartModelMetrics(state) {
  const labels  = state.cities.map(c => c.name);
  const models  = ['logreg', 'persistence'];
  const dispM   = { logreg: 'Logistic Reg.', persistence: 'Persistence' };
  const colorsM = { logreg: '#58a6ffcc', persistence: '#f78166cc' };

  const datasets = models.flatMap(model => [
    {
      label:           `F1 (${dispM[model]})`,
      data:            state.cities.map(c => state.prediction[c.id]?.models?.[model]?.f1 ?? null),
      backgroundColor: colorsM[model],
      borderRadius:    4,
    },
  ]);

  mkChart('chartModelMetrics', {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' } },
      scales: { y: { max: 1, title: { display: true, text: 'F1-score' }, beginAtZero: true } },
    },
  });
}

function chartPrAuc(state) {
  const labels  = state.cities.map(c => c.name);
  const models  = ['logreg', 'persistence'];
  const dispM   = { logreg: 'Logistic Reg.', persistence: 'Persistence' };
  const colorsM = { logreg: '#3fb950cc', persistence: '#d29922cc' };

  const datasets = models.map(model => ({
    label:           dispM[model],
    data:            state.cities.map(c => state.prediction[c.id]?.models?.[model]?.pr_auc ?? null),
    backgroundColor: colorsM[model],
    borderRadius:    4,
  }));

  mkChart('chartPrAuc', {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' } },
      scales: { y: { max: 1, title: { display: true, text: 'PR-AUC' }, beginAtZero: true } },
    },
  });
}

function predCards(state) {
  const wrap = document.getElementById('predCards');
  if (!wrap) return;

  wrap.innerHTML = state.cities.map(city => {
    const p = state.prediction[city.id];
    if (!p) return '';
    const f1  = p.uji_f1 != null ? (p.uji_f1 * 100).toFixed(0) + '%' : '—';
    const f1p = p.uji_f1_persistence != null ? (p.uji_f1_persistence * 100).toFixed(0) + '%' : '—';
    const rec = p.uji_recall  != null ? (p.uji_recall  * 100).toFixed(0) + '%' : '—';
    const pre = p.uji_precision!= null ? (p.uji_precision * 100).toFixed(0) + '%' : '—';
    const better = p.uji_f1 != null && p.uji_f1_persistence != null && p.uji_f1 >= p.uji_f1_persistence;
    return `
      <div class="pred-card">
        <h4 style="color:${city.color}">
          ${city.name}
          <span class="ev-badge ${better ? 'kuat' : 'moderat'}">${better ? '↑ logreg' : '≈ pers.'}</span>
        </h4>
        <div class="pred-row"><span class="lbl">F1 logreg</span><span class="vl">${f1}</span></div>
        <div class="pred-row"><span class="lbl">F1 persistence</span><span class="vl">${f1p}</span></div>
        <div class="pred-row"><span class="lbl">Recall</span><span class="vl">${rec}</span></div>
        <div class="pred-row"><span class="lbl">Precision</span><span class="vl">${pre}</span></div>
        <div class="pred-row"><span class="lbl">Ambang siaga</span><span class="vl">${p.ambang_siaga != null ? p.ambang_siaga.toFixed(3) : '—'}</span></div>
        <div style="margin-top:8px;font-size:11px;color:var(--text2)">${p.catatan}</div>
      </div>
    `;
  }).join('');
}

// ══════════════════════════════════════════════════════════════
// WARM SPELL TAB
// ══════════════════════════════════════════════════════════════
function chartWarmSpell(state) {
  const labels = state.cities.map(c => c.name);

  mkChart('chartWarmSpell', {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Jumlah event',
          data:  state.cities.map(c => state.warmspell[c.id]?.n_spells ?? 0),
          backgroundColor: state.cities.map(c => c.color + 'cc'),
          borderColor:     state.cities.map(c => c.color),
          borderWidth: 1, borderRadius: 4, yAxisID: 'y',
        },
        {
          label: 'Total hari',
          data:  state.cities.map(c => state.warmspell[c.id]?.total_days ?? 0),
          type: 'line',
          borderColor: '#bc8cff',
          backgroundColor: '#bc8cff22',
          tension: 0.3, pointRadius: 5,
          yAxisID: 'y2',
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' } },
      scales: {
        y:  { title: { display: true, text: 'Jumlah event' }, beginAtZero: true },
        y2: { title: { display: true, text: 'Total hari' }, position: 'right', beginAtZero: true, grid: { drawOnChartArea: false } },
      },
    },
  });
}

function chartSpellDist(state) {
  // Bin duration distribution: 3-5, 6-10, 11-20, 21+
  const bins   = ['3–5 hari', '6–10 hari', '11–20 hari', '21+ hari'];
  const ranges = [[3,5],[6,10],[11,20],[21,999]];

  const datasets = state.cities.map(city => {
    const spells = state.warmspell[city.id]?.spells || [];
    return {
      label:           city.name,
      data:            ranges.map(([lo,hi]) => spells.filter(s => s.days >= lo && s.days <= hi).length),
      backgroundColor: city.color + 'cc',
      borderColor:     city.color,
      borderWidth: 1, borderRadius: 4,
    };
  });

  mkChart('chartSpellDist', {
    type: 'bar',
    data: { labels: bins, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' } },
      scales: { y: { title: { display: true, text: 'Jumlah spell' }, beginAtZero: true } },
    },
  });
}

function spellTimeline(state) {
  const wrap = document.getElementById('spellTimeline');
  if (!wrap) return;

  wrap.innerHTML = '<div class="spell-section-title">Timeline Warm Spell per Kota</div>' +
    state.cities.map(city => {
      const ws = state.warmspell[city.id];
      if (!ws) return '';
      const spells = ws.spells;

      const dots = spells.map(s => {
        const intens = Math.min(s.days / ws.max_days, 1);
        const alpha  = 0.3 + intens * 0.7;
        const width  = Math.max(10, Math.min(60, s.days * 2));
        return `<span class="spell-dot"
          style="width:${width}px;background:${city.color}${Math.round(alpha*255).toString(16).padStart(2,'0')}"
          data-tip="${s.start} – ${s.end} (${s.days} hr)"></span>`;
      }).join('');

      return `
        <div class="spell-city-row">
          <h4>
            <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${city.color}"></span>
            <span class="spell-city-name">${city.name}</span>
            <span class="spell-city-meta">${ws.n_spells} event · max ${ws.max_days} hari · total ${ws.total_days} hari</span>
          </h4>
          <div class="spell-dots">${dots}</div>
        </div>
      `;
    }).join('');
}

