"""Generates the schweminOPT Work Centre set (SWC, version 1, 2026): flexible job shops in the shape of a mid-size
make-to-order shop. Every literature set here lets each job visit each machine; in a shop a job visits a few work
centres and can run on any (or some) of a centre's similar machines.

``swc_J_M_k``: J jobs, M machines, instance k. The rule (all draws from numpy's generator, seeded by J, M, k):

- **Work centres**: about M / 3, in the order of the process (sawing before turning before grinding ...). A centre's
  number of machines follows its share of the work, so the centres are loaded alike, with the rounding leaving
  bottlenecks. Machines of a centre differ in speed (factors 1.0 - 1.2).
- **Product families**: about J / 20 (6 to 40), of unequal popularity. A family has a route of 3 to 10 centres in
  process order (a quarter of them return once to an earlier centre) and a base time per step.
- **Jobs**: an order of a family with a lot size (times x 0.4 .. 3); one in ten skips a step of the route. An
  operation runs on any machine of its centre; in centres of more than three machines on the two or three machines
  its family is qualified for.
- **Setup times**: six centres in ten need a changeover between jobs of different families, a base time plus a
  distance between the families (the triangle inequality holds); none within a family. The type of a job is its
  family (``types``), the matrices are families x families, one per centre.
- **Release dates**: four jobs in ten are in the shop at time 0, the others arrive over the first half of the
  horizon H (the work of the most loaded centre per machine).
- **Due dates and weights**: release + the job's work + 0.1 .. 1.0 x TIGHT x H; weights 4 / 2 / 1 for 20 / 60 / 20 %
  of the jobs (as Singer and Pinedo's).

Files: ``swc_J_M_k.json`` (jobs[j][k] = [[machine, duration], ...], family, release, due, weights, centres = the
machines of each, setups = {centre: matrix}), ``swc_index.csv``, ``checksums.sha256``. ``benchmarks.swc.load(name)``
reads one as the model builders take it.

    python benchmarks/flexible_jobshop/instances/SWC2026/generate.py          # writes the files
    python benchmarks/flexible_jobshop/instances/SWC2026/generate.py --check  # regenerates and compares
"""
import csv
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
MASTER_SEED = 20261201
SIZES = ((100, 20), (200, 30), (300, 40), (500, 60), (1000, 100))
PER_SIZE = 3
TIGHT = 0.6  # (due dates: the slack's scale in horizons)


def make(J, M, k):
    rng = np.random.default_rng([MASTER_SEED, J, M, k])
    C = max(6, round(M / 3))
    F = int(np.clip(round(J / 20), 6, 40))
    popularity = rng.dirichlet(np.full(F, 1.5))
    routes, base = [], []
    for f in range(F):
        L = int(rng.integers(3, min(10, C) + 1))
        route = sorted(rng.choice(C, size=L, replace=False).tolist())
        if L < 10 and rng.random() < 0.25:  # (once back to an earlier centre, not next to itself)
            p = int(rng.integers(2, L + 1))
            back = [c for c in route[:p - 1] if p == L or c != route[p]]
            if back:
                route.insert(p, int(back[int(rng.integers(len(back)))]))
        routes.append(route)
        base.append(np.clip(np.round(rng.lognormal(np.log(25.0), 0.6, size=len(route))), 3, 120).astype(int).tolist())
    family = rng.choice(F, size=J, p=popularity).astype(int).tolist()
    steps = []  # (per job: [(centre, duration)])
    for j in range(J):
        f = family[j]
        q = float(np.clip(rng.lognormal(0.0, 0.45), 0.4, 3.0))
        st = [(c, max(1, int(round(b * q)))) for c, b in zip(routes[f], base[f])]
        if len(st) > 3 and rng.random() < 0.1:
            ok = [i for i in range(len(st)) if not (0 < i < len(st) - 1 and st[i - 1][0] == st[i + 1][0])]
            if ok:
                st.pop(ok[int(rng.integers(len(ok)))])
        steps.append(st)
    work = np.zeros(C)
    for st in steps:
        for c, d in st:
            work[c] += d
    size = np.ones(C, dtype=int)  # (machines per centre by its share of the work, largest shortfall first)
    for _ in range(M - C):
        size[int(np.argmax(np.where(size < 8, M * work / work.sum() - size, -1e9)))] += 1
    first = np.concatenate([[0], np.cumsum(size)])
    centres = [list(range(int(first[c]), int(first[c + 1]))) for c in range(C)]
    speed = rng.choice([1.0, 1.0, 1.0, 1.1, 1.2], size=M)
    qualified = {}  # ((family, centre) -> machines), drawn in a fixed order

    def machines_of(f, c):
        if (f, c) not in qualified:
            ms = centres[c]
            if len(ms) > 3:
                ms = sorted(rng.choice(ms, size=int(rng.integers(2, 4)), replace=False).tolist())
            qualified[(f, c)] = ms
        return qualified[(f, c)]

    for f in range(F):
        for c in sorted(set(routes[f])):
            machines_of(f, c)
    jobs = [[[[int(m), max(1, int(round(d * speed[m])))] for m in machines_of(family[j], c)] for c, d in st]
            for j, st in enumerate(steps)]
    setups = {}
    for c in range(C):
        if rng.random() < 0.6:
            durs = [d for st in steps for cc, d in st if cc == c]
            side = max(2, int(round(1.5 * rng.uniform(0.3, 1.0) * (sum(durs) / max(1, len(durs))))))
            pts = rng.integers(0, side + 1, size=(F, 2))
            m = np.abs(pts[:, None, :] - pts[None, :, :]).sum(axis=2) + max(1, int(round(0.2 * side)))
            np.fill_diagonal(m, 0)
            setups[str(c)] = m.astype(int).tolist()
    H = float((work / size).max())
    release = np.where(rng.random(J) < 0.4, 0, rng.integers(0, int(0.5 * H) + 1, size=J)).astype(int).tolist()
    own = [sum(d for _, d in st) for st in steps]
    due = [int(release[j] + own[j] + round(rng.uniform(0.1, 1.0) * TIGHT * H)) for j in range(J)]
    weights = rng.choice([4, 2, 1], size=J, p=[0.2, 0.6, 0.2]).astype(int).tolist()
    return {"name": f"swc_{J}_{M}_{k}", "jobs": jobs, "family": family, "release": release, "due": due,
            "weights": weights, "centres": centres, "setups": setups}


def main(check=False):
    rows, sums, bad = [], [], 0
    for J, M in SIZES:
        for k in range(1, PER_SIZE + 1):
            d = make(J, M, k)
            data = (json.dumps(d, separators=(",", ":")) + "\n").encode()
            f = HERE / f"{d['name']}.json"
            ops = sum(len(job) for job in d["jobs"])
            opts = sum(len(op) for job in d["jobs"] for op in job)
            rows.append((d["name"], J, M, len(d["centres"]), max(d["family"]) + 1, ops, round(ops / J, 2),
                         round(opts / ops, 2), len(d["setups"])))
            sums.append(f"{hashlib.sha256(data).hexdigest()}  {f.name}")
            if check:
                if not f.exists() or f.read_bytes() != data:
                    bad += 1
                    print("differs:", f.name)
            else:
                f.write_bytes(data)
    if check:
        print("ok" if not bad else f"{bad} differ")
        sys.exit(1 if bad else 0)
    with open(HERE / "swc_index.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["instance", "jobs", "machines", "centres", "families", "operations", "operations_per_job",
                    "machines_per_operation", "centres_with_setups"])
        w.writerows(rows)
    (HERE / "checksums.sha256").write_text("\n".join(sums) + "\n")
    for r in rows:
        print(*r)


if __name__ == "__main__":
    main("--check" in sys.argv)
