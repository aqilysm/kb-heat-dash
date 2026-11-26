# KB-Heat · Dasbor Panas Ekstrem Indonesia

Visualisasi interaktif data suhu dan hari ekstrem untuk 5 kota Indonesia (Jakarta, Bandung, Surabaya, Makassar, Medan) periode 1991–2025 dengan proyeksi hingga 2035.

## Cara Menjalankan

```
# Langsung buka di browser (cukup double-klik index.html)
# Atau gunakan server lokal agar fetch JSON berfungsi:
python -m http.server 8080     # Python 3
# lalu buka http://localhost:8080
```

> **Catatan:** karena menggunakan ES Modules (`type="module"`), file harus diakses via HTTP (bukan `file://`).  
> Gunakan ekstensi **Live Server** di VS Code, atau jalankan `python -m http.server`.

## Struktur Proyek

```
kb-heat-web/
├── index.html          # kerangka halaman
├── css/style.css       # tema gelap, panel, callout, responsif
├── js/
│   ├── main.js         # inisialisasi, state, routing tab
│   ├── map.js          # peta Leaflet + circle markers
│   ├── panel.js        # ranking & detail kota
│   ├── charts.js       # semua Chart.js (tren, ENSO, proyeksi, dll)
│   └── slider.js       # slider tahun + strip ONI
├── data/               # JSON hasil prepare_data.py
│   ├── cities.json
│   ├── yearly.json
│   ├── enso.json
│   ├── trend.json
│   ├── projection.json
│   ├── prediction.json
│   └── warmspell.json
├── geo/
│   └── indonesia.geojson   # (placeholder – ganti dengan GeoJSON asli)
└── build/
    └── prepare_data.py     # konversi CSV kb_heat-main → JSON
```

## Regenerasi Data

Jika data sumber di `kb_heat-main` diperbarui:

```bash
cd kb-heat-web
python build/prepare_data.py
```

Pastikan folder `../kb_heat-main/` tersedia relatif dari `kb-heat-web/`.

## GeoJSON Indonesia

File `geo/indonesia.geojson` saat ini adalah bounding-box placeholder.  
Ganti dengan file GeoJSON resmi dari salah satu sumber:

- [superpikar/indonesia-geojson](https://github.com/superpikar/indonesia-geojson)
- [geojson-maps.ash.ms](https://geojson-maps.ash.ms/) → pilih Indonesia, simplify 50%

## Fitur

| Tab | Konten |
|-----|--------|
| 🗺️ **Peta** | Circle marker Leaflet per kota, warna intensitas ekstrem, slider tahun + strip ENSO |
| 📈 **Tren** | Grafik Tmax & hari ekstrem 1991–2025, Sen's slope, p-value Holm, kartu bukti |
| 🌊 **ENSO** | Bar fase El Niño/Netral/La Niña, heatmap bulanan per kota, model SON |
| 🔭 **Proyeksi** | Proyeksi 2026–2035 per kota dengan pita kepercayaan, anomali semua kota, backtest |
| 🤖 **Prediksi** | Metrik F1/Recall/Precision/PR-AUC logreg vs persistence, kartu ambang siaga |
| 🔥 **Warm Spell** | Frekuensi & durasi spell, distribusi, timeline visual |

## Dependensi (CDN)

- [Leaflet 1.9.4](https://leafletjs.com/)
- [Chart.js 4.4.0](https://www.chartjs.org/)
- Tile: CartoDB Dark (tidak butuh API key)

