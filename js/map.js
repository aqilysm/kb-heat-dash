
/**
 * map.js
 * Render peta Leaflet, circle markers, popup, dan heat intensity.
 * Compatible: Localhost & GitHub Pages
 */

import { STATE, showToast } from './main.js';
import { renderPanel } from './panel.js';

let map = null;
let markersLayer = null;
let mapInitialized = false;


// ==========================================
// 1. HEAT COLOR
// ==========================================

function heatColor(pct) {
  if (pct == null || !Number.isFinite(Number(pct))) {
    return '#3a3a3c';
  }

  const v = Math.max(0, Math.min(Number(pct) / 50, 1));

  const r = Math.round(10 + (255 - 10) * v);
  const g = Math.round(132 + (69 - 132) * v);
  const b = Math.round(255 + (58 - 255) * v);

  return `rgb(${r}, ${g}, ${b})`;
}


// ==========================================
// 2. INITIALIZE MAP
// ==========================================

export function initMap(state) {
  const mapElement = document.getElementById('map');

  if (!mapElement) {
    console.error('[Map] Element #map tidak ditemukan.');
    return;
  }

  if (typeof L === 'undefined') {
    console.error('[Map] Leaflet belum dimuat.');
    return;
  }

  // Hindari inisialisasi berulang
  if (mapInitialized && map) {
    map.invalidateSize();
    return;
  }

  try {
    map = L.map('map', {
      center: [-2.5, 118],
      zoom: 5,
      zoomControl: true,
      attributionControl: true,
    });

    // OpenStreetMap tile layer
    L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }
    )
      .on('tileerror', function (error) {
        console.error('[Map] Tile gagal dimuat:', error);
      })
      .addTo(map);

    markersLayer = L.layerGroup().addTo(map);

    mapInitialized = true;

    // Perbaiki ukuran map setelah layout selesai
    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    console.log('[Map] Berhasil diinisialisasi.');

  } catch (error) {
    console.error('[Map] Gagal menginisialisasi:', error);
  }
}


// ==========================================
// 3. RENDER MAP
// ==========================================

export function renderMap(state) {
  if (!map || !markersLayer) {
    console.warn('[Map] Map belum diinisialisasi.');
    return;
  }

  if (!state || !Array.isArray(state.cities)) {
    console.error('[Map] Data cities tidak valid.');
    return;
  }

  markersLayer.clearLayers();

  const yr = state.year;

  console.log(`[Map] Rendering tahun ${yr}, ${state.cities.length} kota.`);

  state.cities.forEach(city => {

    // Validasi koordinat
    const lat = Number(city.lat);
    const lon = Number(city.lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      console.warn(`[Map] Koordinat tidak valid: ${city.name}`);
      return;
    }

    // Data berdasarkan tahun
    const yearData = (state.yearly?.[city.id] || [])
      .find(d => Number(d.year) === Number(yr));

    const pct = yearData?.pct_extreme ?? null;
    const tmax = yearData?.tmax_mean ?? null;

    const color = heatColor(pct);

    const radius = pct != null
      ? Math.max(10, Math.min(36, 10 + Number(pct) * 0.72))
      : 12;

    // Circle marker
    const circle = L.circleMarker([lat, lon], {
      radius,
      fillColor: color,
      color: 'rgba(255,255,255,0.25)',
      weight: 1,
      opacity: 1,
      fillOpacity: 0.85,
    });


    // ======================================
    // POPUP CONTENT
    // ======================================

    const pctStr = pct != null
      ? Number(pct).toFixed(1) + '%'
      : '—';

    const tmaxStr = tmax != null
      ? Number(tmax).toFixed(2) + ' °C'
      : '—';

    const ensoNote = getEnsoNote(city.id, yr, state);

    const popup = L.popup({
      className: 'heat-popup',
      maxWidth: 240,
    }).setContent(`
      <div style="
        font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif;
        -webkit-font-smoothing:antialiased;
      ">

        <div style="
          display:flex;
          align-items:center;
          gap:7px;
          margin-bottom:10px;
        ">
          <span style="
            display:inline-block;
            width:8px;
            height:8px;
            border-radius:50%;
            background:${city.color || color};
            flex-shrink:0;
          "></span>

          <span style="
            font-weight:600;
            font-size:14px;
            letter-spacing:-0.2px;
          ">
            ${city.name || 'Unknown'}
          </span>

          <span style="
            font-size:11px;
            color:#6e6e73;
            font-weight:400;
          ">
            ${city.province || ''}
          </span>
        </div>

        <div style="
          font-size:12px;
          line-height:2;
          color:#aeaeb2;
        ">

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
            <strong style="color:#ff453a">
              ${pctStr}
              ${
                pct != null && city.threshold_c
                  ? ` <span style="color:#6e6e73;font-weight:400">
                      (&gt;${city.threshold_c}°C)
                    </span>`
                  : ''
              }
            </strong>
          </div>

          ${ensoNote}

        </div>

        ${
          city.kalender_waspada
            ? `
              <div style="
                margin-top:10px;
                font-size:11px;
                background:rgba(255,69,58,.08);
                border-left:2px solid #ff453a;
                padding:6px 10px;
                border-radius:4px;
                color:#aeaeb2;
              ">
                Waspada:
                <strong style="color:#f5f5f7">
                  ${city.kalender_waspada}
                </strong>
              </div>
            `
            : ''
        }

      </div>
    `);


    // ======================================
    // MARKER INTERACTIONS
    // ======================================

    circle.bindPopup(popup);

    circle.on('click', () => {
      STATE.activeCity = city.id;

      renderPanel(state, city.id);

      showToast(`${city.name} dipilih`);
    });

    circle.on('mouseover', function () {
      this.openPopup();
    });

    markersLayer.addLayer(circle);

  });

  // Pastikan ukuran map sesuai container
  map.invalidateSize();

  console.log('[Map] Rendering selesai.');
}


// ==========================================
// 4. UPDATE MAP WHEN YEAR CHANGES
// ==========================================

export function updateMapYear(state) {
  renderMap(state);
}


// ==========================================
// 5. ENSO INFORMATION
// ==========================================

function getEnsoNote(cityId, year, state) {

  const city = state.cities.find(c => c.id === cityId);

  if (!city) return '';

  const enso = state.enso?.[city.id];

  if (!enso?.phase_pct) return '';

  const ninoAvg = enso.phase_pct['El Nino'] || 0;

  const yearData = state.yearly?.[city.id]
    ?.find(d => Number(d.year) === Number(year));

  if (!yearData) return '';

  let phase = 'Netral';

  if (yearData.pct_extreme > ninoAvg * 0.6) {
    phase = 'El Niño';
  } else if (yearData.pct_extreme < 1.5) {
    phase = 'La Niña';
  }

  return `
    <div style="display:flex;justify-content:space-between">
      <span>Fase ENSO</span>
      <strong style="color:#f5f5f7">${phase}</strong>
    </div>
  `;
}
