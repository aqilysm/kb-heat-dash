/**
 * map.js
 * Render peta Leaflet (Light Mode), circle markers, floating callouts, dan popup.
 * Compatible: Localhost & GitHub Pages
 */

import { STATE, showToast } from './main.js';
import { renderPanel } from './panel.js';

let map = null;
let markersLayer = null;
let mapInitialized = false;

// Offset label per kota agar tidak bertumpukan di zoom default (khususnya Jakarta & Bandung)
const LABEL_PLACEMENT = {
  medan:    { dir: 'top-right',    dx: 14,  dy: -14 },
  jakarta:  { dir: 'top-left',     dx: -14, dy: -16 },
  bandung:  { dir: 'bottom-right', dx: 14,  dy: 14  },
  surabaya: { dir: 'top-right',    dx: 14,  dy: -16 },
  makassar: { dir: 'top-right',    dx: 14,  dy: -16 },
};


// ==========================================
// 1. HEAT COLOR
// ==========================================

function heatColor(pct) {
  if (pct == null || !Number.isFinite(Number(pct))) {
    return '#6b7280';
  }

  const v = Math.max(0, Math.min(Number(pct) / 50, 1));

  // Cool blue (#0a84ff) -> warm amber (#ff9f0a) -> heat red (#ff3b30)
  let r, g, b;
  if (v < 0.5) {
    const t = v * 2;
    r = Math.round(10 + (255 - 10) * t);
    g = Math.round(132 + (159 - 132) * t);
    b = Math.round(255 + (10 - 255) * t);
  } else {
    const t = (v - 0.5) * 2;
    r = 255;
    g = Math.round(159 + (59 - 159) * t);
    b = Math.round(10 + (48 - 10) * t);
  }

  return `rgb(${r}, ${g}, ${b})`;
}


// ==========================================
// 2. INITIALIZE MAP (LIGHT MODE)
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

  if (mapInitialized && map) {
    map.invalidateSize();
    return;
  }

  try {
    map = L.map('map', {
      center: [-2.2, 108.5],
      zoom: 5,
      zoomControl: false,
      attributionControl: true,
    });

    // Zoom control di kanan atas agar tidak bentrok dengan floating panel kiri
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Light Mode Tile Layers:
    // 1) Stadia Maps Alidade Smooth (Light) — bersih & editorial
    // 2) Fallback otomatis ke OpenStreetMap standar (Light) jika Stadia gagal
    const tileProviders = [
      {
        url: 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png',
        attr: '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
        maxZoom: 20,
        softOsm: false,
      },
      {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors',
        maxZoom: 19,
        softOsm: true,
      },
    ];

    let tileLoaded = false;

    function tryTileProvider(idx) {
      if (idx >= tileProviders.length || tileLoaded) return;
      const prov = tileProviders[idx];
      const layer = L.tileLayer(prov.url, {
        attribution: prov.attr,
        maxZoom: prov.maxZoom,
      });

      let errorCount = 0;
      layer.on('tileerror', () => {
        errorCount++;
        if (errorCount > 4 && !tileLoaded) {
          console.warn(`[Map] Tile provider ${idx} gagal, beralih ke fallback light tile.`);
          map.removeLayer(layer);
          tryTileProvider(idx + 1);
        }
      });

      layer.on('load', () => {
        tileLoaded = true;
        const pane = document.querySelector('.leaflet-tile-pane');
        if (pane) {
          pane.classList.toggle('osm-soft-light', Boolean(prov.softOsm));
        }
      });

      layer.addTo(map);
    }

    tryTileProvider(0);

    markersLayer = L.layerGroup().addTo(map);
    mapInitialized = true;

    // Fit bounds 5 kota dengan padding kiri agar tidak tertutup side panel
    fitCitiesBounds(state);

    setTimeout(() => {
      map.invalidateSize();
    }, 200);

  } catch (error) {
    console.error('[Map] Gagal menginisialisasi:', error);
  }
}

function fitCitiesBounds(state) {
  if (!map || !state?.cities?.length) return;
  const coords = state.cities
    .map(c => [Number(c.lat), Number(c.lon)])
    .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));

  if (!coords.length) return;

  const isMobile = window.innerWidth <= 720;
  map.fitBounds(coords, {
    paddingTopLeft:     isMobile ? [36, 76] : [300, 82],
    paddingBottomRight: isMobile ? [36, 90] : [60, 96],
    maxZoom: 6,
  });
}

export function invalidateMap() {
  if (map) {
    map.invalidateSize();
  }
}

export function focusCityOnMap(cityId) {
  if (!map || !STATE?.cities) return;
  const city = STATE.cities.find(c => c.id === cityId);
  if (!city) return;
  renderMap(STATE);
  const lat = Number(city.lat);
  const lon = Number(city.lon);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    map.panTo([lat, lon], { animate: true, duration: 0.45 });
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

  state.cities.forEach(city => {
    const lat = Number(city.lat);
    const lon = Number(city.lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return;
    }

    const yearData = (state.yearly?.[city.id] || [])
      .find(d => Number(d.year) === Number(yr));

    const pct  = yearData?.pct_extreme ?? null;
    const tmax = yearData?.tmax_mean ?? null;
    const color = heatColor(pct);
    const isActive = state.activeCity === city.id;

    const radius = pct != null
      ? Math.max(10, Math.min(34, 10 + Number(pct) * 0.68))
      : 11;

    // Outer highlight ring jika kota sedang dipilih
    if (isActive) {
      const halo = L.circleMarker([lat, lon], {
        radius: radius + 7,
        fillColor: color,
        color: '#111827',
        weight: 2,
        opacity: 0.85,
        fillOpacity: 0.14,
        interactive: false,
      });
      markersLayer.addLayer(halo);
    }

    // Circle marker (kontras tinggi di atas peta light mode)
    const circle = L.circleMarker([lat, lon], {
      radius,
      fillColor: color,
      color: '#ffffff',
      weight: isActive ? 2.5 : 2,
      opacity: 0.95,
      fillOpacity: 0.86,
    });

    // ======================================
    // POPUP CONTENT
    // ======================================

    const pctStr  = pct  != null ? Number(pct).toFixed(1) + '%' : '—';
    const tmaxStr = tmax != null ? Number(tmax).toFixed(2) + ' °C' : '—';
    const tmaxShort = tmax != null ? Number(tmax).toFixed(1) + '°C' : '—';
    const ensoNote = getEnsoNote(city.id, yr, state);

    const popup = L.popup({
      className: 'heat-popup',
      maxWidth: 248,
      offset: [0, -6],
    }).setContent(`
      <div style="
        font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif;
        -webkit-font-smoothing:antialiased;
      ">
        <div style="display:flex;align-items:center;gap:7px;margin-bottom:10px;">
          <span style="
            display:inline-block;width:8px;height:8px;border-radius:50%;
            background:${city.color || color};flex-shrink:0;
          "></span>
          <span style="font-weight:600;font-size:14px;letter-spacing:-0.2px;">
            ${city.name || 'Unknown'}
          </span>
          <span style="font-size:11px;color:#8e8e93;font-weight:400;">
            ${city.province || ''}
          </span>
        </div>

        <div style="font-size:12px;line-height:2;color:#aeaeb2;">
          <div style="display:flex;justify-content:space-between;gap:14px">
            <span>Tahun</span>
            <strong style="color:#f5f5f7">${yr}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;gap:14px">
            <span>Tmax rata-rata</span>
            <strong style="color:#ff9f0a">${tmaxStr}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;gap:14px">
            <span>Hari ekstrem</span>
            <strong style="color:#ff453a">
              ${pctStr}
              ${pct != null && city.threshold_c
                ? `<span style="color:#8e8e93;font-weight:400">(&gt;${city.threshold_c}°C)</span>`
                : ''}
            </strong>
          </div>
          ${ensoNote}
        </div>

        ${city.kalender_waspada ? `
          <div style="
            margin-top:10px;font-size:11px;
            background:rgba(255,69,58,.1);border-left:2px solid #ff453a;
            padding:6px 10px;border-radius:4px;color:#c7c7cc;
          ">
            Waspada: <strong style="color:#f5f5f7">${city.kalender_waspada}</strong>
          </div>` : ''}
      </div>
    `);

    circle.bindPopup(popup);

    circle.on('click', () => {
      STATE.activeCity = city.id;
      renderPanel(state, city.id);
      renderMap(state);
      showToast(`${city.name} dipilih`);
    });

    circle.on('mouseover', function () {
      this.openPopup();
    });

    markersLayer.addLayer(circle);

    // ── Floating City Callout Pill (terbaca tajam di atas peta light mode) ──
    const pos = LABEL_PLACEMENT[city.id] || { dir: 'top-right', dx: 14, dy: -16 };
    const labelIcon = L.divIcon({
      className: 'city-label-icon',
      html: `<div class="city-callout dir-${pos.dir}${isActive ? ' active' : ''}" style="--dx:${pos.dx}px;--dy:${pos.dy}px">
        <div class="cc-title">${city.name}</div>
        <div class="cc-pill">
          <span class="cc-dot" style="background:${color}"></span>
          <span class="cc-pct">${pctStr}</span>
          <span class="cc-sep">·</span>
          <span class="cc-tmax">${tmaxShort}</span>
        </div>
      </div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    const labelMarker = L.marker([lat, lon], {
      icon: labelIcon,
      interactive: true,
      keyboard: false,
    });
    labelMarker.on('click', () => {
      STATE.activeCity = city.id;
      renderPanel(state, city.id);
      renderMap(state);
      showToast(`${city.name} dipilih`);
    });
    markersLayer.addLayer(labelMarker);
  });

  map.invalidateSize();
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
    <div style="display:flex;justify-content:space-between;gap:14px">
      <span>Fase ENSO</span>
      <strong style="color:#f5f5f7">${phase}</strong>
    </div>
  `;
}
