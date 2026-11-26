"""
prepare_data.py
Konversi CSV dari kb_heat-main → JSON di folder ../data/
Jalankan: python build/prepare_data.py
"""

import json, os, csv, math
from pathlib import Path
from collections import defaultdict

ROOT   = Path(__file__).parent.parent          # kb-heat-web/
SRC    = ROOT.parent / "kb_heat-main"          # kb_heat-main/
OUT    = ROOT / "data"
OUT.mkdir(exist_ok=True)

EP     = SRC / "export_postgres"
HASIL  = SRC / "hasil"
STATS  = HASIL / "stats"
PROJ   = HASIL / "proyeksi"
PRED   = HASIL / "prediksi"
ATURAN = HASIL / "aturan"

# ── helpers ─────────────────────────────────────────────────────────────────
def read_csv(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))

def flt(v, default=None):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default

def save(name, obj):
    p = OUT / name
    with open(p, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print(f"  ✓ {name}  ({p.stat().st_size/1024:.1f} KB)")

# ── city lookup ──────────────────────────────────────────────────────────────
dim_city   = read_csv(EP / "dim_city.csv")
thresholds = read_csv(EP / "ref_heat_threshold.csv")

thr_map = {r["city_id"]: flt(r["threshold_value"]) for r in thresholds}

ID_TO_CODE = {r["city_id"]: r["city_code"] for r in dim_city}
CODE_TO_ID = {r["city_code"]: r["city_id"] for r in dim_city}
NAME_TO_CODE = {}
for r in dim_city:
    NAME_TO_CODE[r["city_name"].lower()] = r["city_code"]
    NAME_TO_CODE[r["city_name"]] = r["city_code"]

def name_to_code(name):
    return NAME_TO_CODE.get(name, name.lower())

# ═══════════════════════════════════════════════════════════════════════════
# 1. cities.json
# ═══════════════════════════════════════════════════════════════════════════
print("\n[1] cities.json")

CITY_COLOR = {
    "jakarta":  "#FF6B6B",
    "bandung":  "#4ECDC4",
    "surabaya": "#FFE66D",
    "makassar": "#FF8C42",
    "medan":    "#A8E6CF",
}

aturan_rows = read_csv(ATURAN / "aturan_rekomendasi.csv")
aturan_map  = {r["kota"].lower(): r for r in aturan_rows}

cities = []
for r in dim_city:
    code = r["city_code"]
    cid  = r["city_id"]
    a    = aturan_map.get(r["city_name"].lower(), {})
    cities.append({
        "id":          code,
        "city_id":     int(cid),
        "name":        r["city_name"],
        "province":    r["province"],
        "geo_type":    r["geo_type"],
        "lat":         flt(r["req_latitude"]),
        "lon":         flt(r["req_longitude"]),
        "elevation_m": flt(r["elevation_m"]),
        "threshold_c": thr_map.get(cid),
        "color":       CITY_COLOR.get(code, "#CCCCCC"),
        "kalender_waspada": a.get("kalender_waspada", ""),
        "naik_el_nino":    a.get("naik_saat_el_nino", ""),
        "catatan_model":   a.get("catatan_model", ""),
        "ambang_siaga":    flt(a.get("ambang_siaga_logreg_dari_validasi")),
        "n_warm_spell":    int(a["n_warm_spell_1991_2025"]) if a.get("n_warm_spell_1991_2025") else None,
        "max_spell_days":  int(a["warm_spell_terpanjang_hari"]) if a.get("warm_spell_terpanjang_hari") else None,
    })

save("cities.json", cities)

# ═══════════════════════════════════════════════════════════════════════════
# 2. yearly.json
# ═══════════════════════════════════════════════════════════════════════════
print("\n[2] yearly.json")

mv_ext = read_csv(EP / "mv_extreme_yearly.csv")
tmax_yr = read_csv(SRC / "analytics_results" /
                   "010_SELECT_c_city_name__y_year__y_tmax_mean.csv")

# build tmax lookup by city_id+year
tmax_lookup = {}
for r in tmax_yr:
    code = name_to_code(r["city_name"])
    tmax_lookup[(code, r["year"])] = flt(r["tmax_mean_c"])

yearly = defaultdict(list)
for r in mv_ext:
    code = ID_TO_CODE.get(r["city_id"], r["city_id"])
    yr   = r["year"]
    yearly[code].append({
        "year":        int(yr),
        "n_days":      int(r["n_days"]),
        "n_extreme":   int(r["n_extreme_days"]),
        "pct_extreme": flt(r["pct_extreme"]),
        "tmax_mean":   flt(r["tmax_mean_c"]),
        "tmax_peak":   flt(r["tmax_peak_c"]),
    })

for code in yearly:
    yearly[code].sort(key=lambda x: x["year"])

save("yearly.json", dict(yearly))

# ═══════════════════════════════════════════════════════════════════════════
# 3. enso.json
# ═══════════════════════════════════════════════════════════════════════════
print("\n[3] enso.json")

phase_overall  = read_csv(SRC / "analytics_results" /
                          "015_SELECT_city_name__enso_phase__COUNT____A.csv")
month_ext      = read_csv(STATS / "enso_kota_bulan_pct_ekstrem.csv")
enso_musim     = read_csv(STATS / "enso_musim.csv")
enso_tren      = read_csv(STATS / "enso_model_terkoreksi_tren.csv")

# overall pct by city & phase
phase_map = defaultdict(dict)
for r in phase_overall:
    code = name_to_code(r["city_name"])
    phase_map[code][r["enso_phase"]] = flt(r["pct_ekstrem"])

# monthly heatmap: city → list of {month, el_nino, netral, la_nina}
month_map = defaultdict(list)
for r in month_ext:
    code = name_to_code(r["kota"])
    month_map[code].append({
        "month":    int(r["bulan"]),
        "el_nino":  flt(r.get("rerata_El Nino") or r.get("rerata_El Niño"), 0),
        "netral":   flt(r["rerata_Netral"], 0),
        "la_nina":  flt(r.get("rerata_La Nina") or r.get("rerata_La Niña"), 0),
        "p_holm":   flt(r.get("p_holm_kw")),
    })
for code in month_map:
    month_map[code].sort(key=lambda x: x["month"])

# SON effect model coefficients
son_map = defaultdict(dict)
for r in enso_tren:
    if r["musim"] == "SON (Sep-Nov)":
        code = name_to_code(r["kota"])
        son_map[code][r["suku"]] = {
            "koef": flt(r["koef_poin_persen"]),
            "se":   flt(r["se_hc3"]),
            "p":    flt(r["p"]),
        }

enso_out = {}
for code in phase_map:
    enso_out[code] = {
        "phase_pct":  phase_map[code],
        "monthly":    month_map.get(code, []),
        "son_model":  son_map.get(code, {}),
    }

save("enso.json", enso_out)

# ═══════════════════════════════════════════════════════════════════════════
# 4. trend.json
# ═══════════════════════════════════════════════════════════════════════════
print("\n[4] trend.json")

mk_rows   = read_csv(STATS / "trend_mk.csv")
tren_ringkas = read_csv(PROJ / "tren_ringkas.csv")

# index tren_ringkas by city_code
tren_map = {r["city_code"]: r for r in tren_ringkas}

trend_out = {}
# collect both tmax_mean_c and n_extreme_days per city
city_vars = defaultdict(dict)
for r in mk_rows:
    code = name_to_code(r["kota"])
    city_vars[code][r["variabel"]] = {
        "sen_per_dekade": flt(r["sen_per_dekade"]),
        "z":              flt(r["z"]),
        "p_mentah":       flt(r["p_mentah"]),
        "p_holm":         flt(r["p_holm"]),
        "signifikan":     r["signifikan_holm"].strip().lower() == "true",
    }

for code, vars in city_vars.items():
    tr = tren_map.get(code, {})
    # evidence label
    tmax_sig = vars.get("tmax_mean_c", {}).get("signifikan", False)
    ext_sig  = vars.get("n_extreme_days", {}).get("signifikan", False)
    if tmax_sig and ext_sig:
        bukti = "kuat"
    elif tmax_sig or ext_sig:
        bukti = "moderat"
    else:
        bukti = "lemah"

    trend_out[code] = {
        "tmax_mean": vars.get("tmax_mean_c", {}),
        "n_extreme": vars.get("n_extreme_days", {}),
        "ols_slope_c_per_dekade": flt(tr.get("ols_slope_c_per_dekade")),
        "ols_ci_lo":  flt(tr.get("ols_slope_ci95_lo")),
        "ols_ci_hi":  flt(tr.get("ols_slope_ci95_hi")),
        "r2":         flt(tr.get("r2")),
        "baseline_c": flt(tr.get("tmax_baseline_1991_2020_c")),
        "proyeksi_2035_c": flt(tr.get("proyeksi_2035_c")),
        "pred_lo_2035": flt(tr.get("pred_lo_2035_c")),
        "pred_hi_2035": flt(tr.get("pred_hi_2035_c")),
        "bukti": bukti,
    }

save("trend.json", trend_out)

# ═══════════════════════════════════════════════════════════════════════════
# 5. projection.json
# ═══════════════════════════════════════════════════════════════════════════
print("\n[5] projection.json")

proj_rows = read_csv(PROJ / "proyeksi_tmax.csv")
back_rows = read_csv(PROJ / "backtest_proyeksi.csv")

proj_map = defaultdict(list)
for r in proj_rows:
    code = r["city_code"]
    proj_map[code].append({
        "year":     int(float(r["year"])),
        "yhat":     flt(r["yhat_c"]),
        "tren_lo":  flt(r["tren_lo_c"]),
        "tren_hi":  flt(r["tren_hi_c"]),
        "pred_lo":  flt(r["pred_lo_c"]),
        "pred_hi":  flt(r["pred_hi_c"]),
        "anom":     flt(r["anomali_vs_baseline_c"]),
    })

back_map = {r["city_code"]: {
    "tahun_latih": r["tahun_latih"],
    "tahun_uji":   r["tahun_uji"],
    "cakupan_95":  flt(r["cakupan_pita_95"]),
    "mae_tren":    flt(r["mae_tren_c"]),
    "mae_rata2":   flt(r["mae_rata2_latih_c"]),
} for r in back_rows}

proj_out = {}
for code in proj_map:
    proj_map[code].sort(key=lambda x: x["year"])
    proj_out[code] = {
        "proyeksi": proj_map[code],
        "backtest": back_map.get(code, {}),
    }

save("projection.json", proj_out)

# ═══════════════════════════════════════════════════════════════════════════
# 6. prediction.json
# ═══════════════════════════════════════════════════════════════════════════
print("\n[6] prediction.json")

pred_rows = read_csv(PRED / "metrik_prediksi.csv")

# keep only "uji" split, "semua" tahun, aggregate by city & model
pred_agg = defaultdict(lambda: defaultdict(dict))
for r in pred_rows:
    if r["split"] != "uji" or r["tahun"] != "semua":
        continue
    city = r["city"]
    model = r["model"]
    pred_agg[city][model] = {
        "n":          int(r["n"]) if r["n"] else None,
        "n_pos":      int(r["n_pos"]) if r["n_pos"] else None,
        "precision":  flt(r["precision"]),
        "recall":     flt(r["recall"]),
        "f1":         flt(r["f1"]),
        "pr_auc":     flt(r["pr_auc"]),
        "ambang":     flt(r["ambang"]),
        "prevalensi": flt(r["prevalensi"]),
    }

# merge with aturan info
pred_out = {}
for r in aturan_rows:
    code = name_to_code(r["kota"])
    pred_out[code] = {
        "models":    dict(pred_agg.get(code, {})),
        "ambang_siaga": flt(r["ambang_siaga_logreg_dari_validasi"]),
        "uji_recall":   flt(r["uji_recall_logreg"]),
        "uji_precision":flt(r["uji_precision_logreg"]),
        "uji_f1":       flt(r["uji_f1_logreg"]),
        "uji_f1_persistence": flt(r["uji_f1_persistence"]),
        "catatan":     r.get("catatan_model", ""),
    }

save("prediction.json", pred_out)

# ═══════════════════════════════════════════════════════════════════════════
# 7. warmspell.json
# ═══════════════════════════════════════════════════════════════════════════
print("\n[7] warmspell.json")

ws_rows = read_csv(EP / "mv_warm_spell.csv")

ws_map = defaultdict(list)
for r in ws_rows:
    code = ID_TO_CODE.get(r["city_id"], r["city_id"])
    ws_map[code].append({
        "start": r["start_date"],
        "end":   r["end_date"],
        "days":  int(r["duration_days"]),
    })

# summary per city
ws_out = {}
for code, spells in ws_map.items():
    spells.sort(key=lambda x: x["start"])
    total_days = sum(s["days"] for s in spells)
    max_days   = max(s["days"] for s in spells)
    ws_out[code] = {
        "n_spells":   len(spells),
        "max_days":   max_days,
        "total_days": total_days,
        "spells":     spells,
    }

save("warmspell.json", ws_out)

print("\n✅ Semua JSON berhasil dibuat di", OUT)

