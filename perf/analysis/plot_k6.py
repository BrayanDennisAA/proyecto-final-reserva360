#!/usr/bin/env python3
"""Genera gráficas y tabla por ventana a partir de la salida `k6 --out json=<x>.json.gz`.
Uso: python3 perf/analysis/plot_k6.py artifacts/k6/load.json.gz qa-deliverables/05-performance/charts [ventana_s]
Requiere matplotlib (opcional; sólo para el informe)."""
import gzip, json, sys, os, collections, statistics
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from datetime import datetime

src, outdir = sys.argv[1], sys.argv[2]
win = float(sys.argv[3]) if len(sys.argv) > 3 else 5.0
name = os.path.basename(src).replace(".json.gz", "")
os.makedirs(outdir, exist_ok=True)

def ts(s): return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()
dur = collections.defaultdict(lambda: collections.defaultdict(list))  # kind -> bucket -> [ms]
vus = {}; reqs = collections.Counter(); fails = collections.Counter()
t0 = None
with gzip.open(src, "rt") as f:
    for line in f:
        if '"type":"Point"' not in line: continue
        d = json.loads(line); m = d["metric"]
        if m not in ("http_req_duration", "vus", "http_reqs", "http_req_failed"): continue
        t = ts(d["data"]["time"]); t0 = t if t0 is None else min(t0, t)
        b = int((t - t0) // win)
        v = d["data"]["value"]; kind = d["data"]["tags"].get("kind", "otros")
        if m == "http_req_duration" and kind in ("query", "booking"): dur[kind][b].append(v)
        elif m == "vus": vus[b] = max(vus.get(b, 0), v)
        elif m == "http_reqs": reqs[b] += 1
        elif m == "http_req_failed": fails[b] += int(v)

def p95(xs):
    xs = sorted(xs); return xs[min(len(xs) - 1, int(0.95 * len(xs)))] if xs else float("nan")
buckets = sorted(set(reqs) | set(vus))
x = [b * win for b in buckets]
fig, ax = plt.subplots(3, 1, figsize=(10, 8), sharex=True)
ax[0].plot(x, [vus.get(b, 0) for b in buckets], color="tab:gray"); ax[0].set_ylabel("VUs")
ax[1].plot(x, [reqs[b] / win for b in buckets], color="tab:blue"); ax[1].set_ylabel("req/s")
for kind, col in (("query", "tab:green"), ("booking", "tab:red")):
    ax[2].plot(x, [p95(dur[kind].get(b, [])) for b in buckets], label=f"p95 {kind}", color=col)
ax[2].set_ylabel("p95 (ms)"); ax[2].set_xlabel(f"tiempo (s, ventanas de {win:g}s)"); ax[2].legend()
fig.suptitle(f"k6 – {name}"); fig.tight_layout(); fig.savefig(os.path.join(outdir, f"{name}.png"), dpi=110)

# Tabla por escalón de VUs (para localizar degradación)
by_vu = collections.defaultdict(lambda: {"q": [], "b": [], "rps": []})
for b in buckets:
    lvl = int(round(vus.get(b, 0) / 10.0) * 10)
    by_vu[lvl]["q"] += dur["query"].get(b, []); by_vu[lvl]["b"] += dur["booking"].get(b, []); by_vu[lvl]["rps"].append(reqs[b] / win)
rows = ["| VUs (≈) | req/s medio | p95 consultas (ms) | p95 reserva (ms) |", "|---:|---:|---:|---:|"]
for lvl in sorted(by_vu):
    r = by_vu[lvl]
    if len(r["rps"]) < 2: continue
    rows.append(f"| {lvl} | {statistics.mean(r['rps']):.0f} | {p95(r['q']):.1f} | {p95(r['b']):.1f} |")
open(os.path.join(outdir, f"{name}-por-vus.md"), "w").write("\n".join(rows) + "\n")
print(name, "OK;", "errores totales:", sum(fails.values()))
