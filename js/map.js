/**
 * map.js – render peta Leaflet, circle markers, popup
 */
import { STATE, onYearChange, showToast } from './main.js';
import { renderPanel } from './panel.js';

let map, markersLayer;

// heat intensity: biru dingin → oranye → merah panas
function heatColor(pct) {
  if (pct == null) return '#3a3a3c';
  const v = Math.min(pct / 50, 1);
  const r = Math.round(10  + (255 - 10 ) * v);
  const g = Math.round(132 + (69  - 132) * v);
  const b = Math.round(255 + (58  - 255) * v);
  return `rgb(${r},${g},${b})`;
}

export function initMap(state) {
  map = L.map('map', {
    center: [-2.5, 118],
    zoom: 5,
    zoomControl: true,
    attributionControl: true,
  });

  L.tileLayer(
    'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png',
    {
      attribution: '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a> &copy; <a href="https://www.openstreetmap.org">OSM</a>',
      maxZoom: 20,
    }
  ).addTo(map);

  markersLayer = L.layerGroup().addTo(map);
}

export function renderMap(state) {
  if (!map) return;
  markersLayer.clearLayers();

  const yr = state.year;

  state.cities.forEach(city => {
    const yearData = (state.yearly[city.id] || []).find(d => d.year === yr);
    const pct  = yearData ? yearData.pct_extreme : null;
    const tmax = yearData ? yearData.tmax_mean   : null;

    const color  = heatColor(pct);
    const radius = pct != null ? Math.max(10, Math.min(36, 10 + pct * 0.72)) : 12;

    const circle = L.circleMarker([city.lat, city.lon], {
      radius,
      fillColor:   color,
      color:       'rgba(255,255,255,0.15)',
      weight:      1,
      opacity:     1,
      fillOpacity: 0.85,
    });

    const pctStr  = pct  != null ? pct.toFixed(1)  + '%'   : '—';
    const tmaxStr = tmax != null ? tmax.toFixed(2) + ' °C' : '—';
    const ensoNote = getEnsoNote(city.id, yr, state);

    const popup = L.popup({ className: 'heat-popup', maxWidth: 240 }).setContent(`
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif;-webkit-font-smoothing:antialiased">
        <div style="display:flex;align-items:center;gap:7px;margin-bottom:10px">
          <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${city.color};flex-shrink:0"></span>
          <span style="font-weight:600;font-size:14px;letter-spacing:-0.2px">${city.name}</span>
          <span style="font-size:11px;color:#6e6e73;font-weight:400">${city.province}</span>
        </div>
        <div style="font-size:12px;line-height:2;color:#aeaeb2">
          <div style="display:flex;justify-content:space-between">
            <span>Tahun</span>
            <strong style="color:#f5f5f7">${yr}</strong>
          </div>
          <div style="display:flex;justify-content:space-between">
            <span>Tmax rata-rata</span>
            <strong style="color:#ff9f0a">${tmaxStr}</strong>
          </div>
          <div style="display:flex;justify-content:space-between">
            <span>Hari ekstrem</span>
            <strong style="color:#ff453a">${pctStr}${pct != null && city.threshold_c ? ` <span style="color:#6e6e73;font-weight:400">(>${city.threshold_c}°C)</span>` : ''}</strong>
          </div>
          ${ensoNote}
        </div>
        ${city.kalender_waspada ? `
        <div style="margin-top:10px;font-size:11px;background:rgba(255,69,58,.08);border-left:2px solid #ff453a;padding:6px 10px;border-radius:4px;color:#aeaeb2">
          Waspada: <strong style="color:#f5f5f7">${city.kalender_waspada}</strong>
        </div>` : ''}
      </div>
    `);

    circle.bindPopup(popup);
    circle.on('click', () => {
      STATE.activeCity = city.id;
      renderPanel(state, city.id);
      showToast(`${city.name} dipilih`);
    });
    circle.on('mouseover', function () { this.openPopup(); });

    markersLayer.addLayer(circle);
  });
}

export function updateMapYear(state) {
  renderMap(state);
}

// Fase ENSO heuristik dari data tahunan
function getEnsoNote(cityId, year, state) {
  const city = state.cities.find(c => c.id === cityId);
  if (!city) return '';
  const enso = state.enso[city.id];
  if (!enso?.phase_pct) return '';

  const ninoAvg = enso.phase_pct['El Nino'] || 0;
  const yr      = state.yearly[city.id]?.find(d => d.year === year);
  if (!yr) return '';

  let phase = 'Netral';
  if (yr.pct_extreme > ninoAvg * 0.6) phase = 'El Niño';
  else if (yr.pct_extreme < 1.5)      phase = 'La Niña';

  return `
    <div style="display:flex;justify-content:space-between">
      <span>Fase ENSO</span>
      <strong style="color:#f5f5f7">${phase}</strong>
    </div>`;
}
