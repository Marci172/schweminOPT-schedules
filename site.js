"use strict";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = v => v == null ? "–" : Number(v).toLocaleString("en-US");
const NAT = new Intl.Collator("en", { numeric: true });  // (instance names in number order: dmu9 < dmu41, tai_.._2 < tai_.._10)
const secs = (t, exact) => t == null ? "–" : (exact ? "" : "≤ ") + (t < 10 ? t.toFixed(1) : Math.round(t).toLocaleString("en-US")) + " s";
const gpuName = s => (s || "").split(" · ")[0].replace(/ \(\d+ GB\)/, "");
const VERDICT = { "improves the best known value": ["improves", "below best known"],
                  "equals the best known value": ["equals", "best known"],
                  "above the best known value": ["above", "above best known"] };
// (rows with a reference other than a best known value, r.ref: our scaling set against OptalCP's run)
// (how tight the due dates are: the factor on a job's work for literature instances, tau for our set)
const tight = r => r.factor ? "factor " + r.factor : "tau " + r.tau.toFixed(2);
const verdict = r => { const v = VERDICT[r.verdict]; if (!v) return ["", r.ref_failed ? "no OptalCP solution" : "–"];
  return r.ref ? [v[0], { improves: "below OptalCP", equals: "equal to OptalCP", above: "above OptalCP" }[v[0]]] : v; };
const PROBLEM = (p => p === "fjsp" || p === "fjsps" || p === "dd" || p === "swc" || p === "cal" ? p : "jsp")(new URLSearchParams(location.search).get("p"));
const CAL = PROBLEM === "cal";  // (shops with calendars: weighted days late, a Gantt chart with shifts)
const SWC = PROBLEM === "swc";  // (the work centre set: several objectives per instance, and fronts)
const SETUPS = PROBLEM === "fjsps";  // (flexible job shop with sequence-dependent setup times: its own tab and data)
const DUE = PROBLEM === "dd";  // (job shop with due dates, total weighted tardiness: its own tab and data)
const ONE = PROBLEM === "fjsp" || PROBLEM === "fjsps";  // (.fjs instances: machines numbered from 1)
const INDEX = { jsp: "index", fjsp: "fjsp_index", fjsps: "fjsps_index", dd: "dd_index", swc: "swc_index", cal: "cal_index" }[PROBLEM];
const DATA = { jsp: "", fjsp: "fjsp/", fjsps: "fjsps/", dd: "dd/", swc: "swc/", cal: "cal/" }[PROBLEM];
const LEAD = {
  jsp: `For every instance, the best schedule our GPU solvers have found. Each one is checked independently against
  ScheduleOpt's instance file (job order, machine capacity, makespan recomputed from the machine sequences) and compared with
  ScheduleOpt's best known bounds. Click an instance for its Gantt chart. Every instance can be downloaded as text
  (first line: jobs and machines; then one line per job with its operations as machine and duration pairs in route
  order, machines numbered from 0), every schedule in ScheduleOpt's solution format.`,
  fjsp: `For every instance, the best schedule our GPU solver has found; every operation runs on one machine chosen among
  its options. Each schedule is checked independently against the instance file (the machine is one of the operation's
  options, job order, machine capacity, makespan recomputed from the machine sequences) and compared with ScheduleOpt's
  best known bounds. Our own scaling set (SFJS) has no literature values; its schedules are compared with a run of
  OptalCP on the same instance. Click an instance for its Gantt chart. Instances download in the .fjs format (first
  line: jobs, machines; then per job its number of operations and, per operation, the number of options followed by
  machine and duration pairs, machines numbered from 1); schedules as JSON with the machine and the start time of
  every operation, job by job.`,
  fjsps: `Flexible job shop with sequence-dependent setup times: between two operations that follow each other on a
  machine, the machine needs a setup time that depends on the two jobs. For every instance, the best schedule our GPU
  solver has found. Each schedule is checked independently against the instance file and the setup times (the machine
  is one of the operation's options, job order, machine capacity including the setup between neighbours on a machine).
  There are no literature values for these instances; the schedules are compared with a run of OptalCP on the same
  instance at equal time. Click an instance for its Gantt chart. An instance is its .fjs file plus its setup times
  (JSON); schedules download as JSON with the machine and the start time of every operation, job by job.`,
  dd: `Job shop instances with due dates, for the total weighted tardiness: the sum over the jobs of weight ×
  max(0, end of the job − due date). For every instance, the best schedule our GPU solver has found. Each schedule is
  checked independently against the instance file and its due dates (job order, machine capacity, total weighted
  tardiness recomputed from the start times). Our own instances have no literature values; their schedules are
  compared with a run of OptalCP on the same instance at equal time. The literature's instances (Lawrence's, first
  below) are compared with the best known values. Click an instance for its Gantt chart. An
  instance is its base file plus its due dates and weights (JSON); schedules download as JSON with the start time of
  every operation, job by job. The flexible job shop instances of the set have no schedules yet.`,
  swc: `Instances in the shape of a make-to-order shop: jobs visit a few work centres, an operation can run on
  several machines of its centre, machines need a changeover between product families, and jobs have release dates,
  due dates and priorities. Below, per objective, the schedule our GPU solver found for instance 1 of every size,
  and the Pareto fronts of tardiness against setup time. Each schedule is checked independently against the instance
  file (machine options, release dates, job order, machine capacity including changeovers) and its objective is
  recomputed. There are no literature values; the schedules are compared with a run of OptalCP on the same model at
  the same time. Click an instance for its Gantt chart.`,
  cal: `Shops with shift calendars: jobs visit a few work centres, an operation can run on several machines, machines need a
  setup when the product family changes, and work stops at night, at weekends and during downtimes. The goal is to
  keep the days late as low as possible, weighted by priority. For every shop, the schedule our GPU
  solver found in 20 or 60 seconds. Each schedule is checked independently against the shop's file (machine options,
  shifts, setups, lags, deadlines), and its days late are computed again. The schedules are compared with a run of OptalCP
  at the same time limit. Click a shop for its Gantt chart.` };

// ---------------------------------------------------------------- index page
// (v: the build stamp, appended to every data URL: GitHub Pages lets browsers cache files for 10 minutes, and old data
// with a new script showed empty columns)
async function siteIndex(v) {
  const F = PROBLEM !== "jsp";
  document.getElementById("tab-" + PROBLEM).classList.add("on");
  document.getElementById("h1").textContent = { jsp: "schweminOPT best job shop schedules",
    fjsp: "schweminOPT best flexible job shop schedules",
    fjsps: "schweminOPT best flexible job shop schedules with setup times",
    dd: "schweminOPT best job shop schedules with due dates",
    swc: "schweminOPT schedules for the work centre set",
    cal: "schweminOPT schedules for shops with calendars" }[PROBLEM];
  document.getElementById("lead").textContent = LEAD[PROBLEM].replace(/\s+/g, " ");
  const data = await (await fetch(`data/${INDEX}.json?v=${v}`)).json();
  const rows = data.rows;
  const lit = rows.filter(r => !r.ref && r.ub != null), own = rows.filter(r => !(!r.ref && r.ub != null));
  const cnt = k => lit.filter(r => VERDICT[r.verdict] && VERDICT[r.verdict][0] === k).length;
  const vs = k => rows.filter(r => verdict(r)[0] === k).length;
  document.getElementById("tiles").innerHTML = (CAL
    ? [["shops in the set", data.set.length], ["with a schedule", rows.length],
       ["proven optimal", rows.filter(r => r.optimum === r.objective).length], ["below OptalCP", vs("improves")],
       ["equal to OptalCP", vs("equals")], ["above OptalCP", vs("above")], ["no OptalCP solution", rows.filter(r => r.ref_failed).length]]
    : SWC
    ? [["instances in the set", data.set.length], ["schedules below", rows.length], ["below OptalCP", vs("improves")],
       ["equal to OptalCP", vs("equals")], ["above OptalCP", vs("above")], ["Pareto fronts", data.fronts.length]]
    : SETUPS || DUE
    ? [["instances", rows.length], [DUE ? "below the reference" : "below OptalCP", vs("improves")],
       [DUE ? "equal to the reference" : "equal to OptalCP", vs("equals")],
       [DUE ? "above the reference" : "above OptalCP", vs("above")]]
        .concat(DUE ? [["without a late job", rows.filter(r => r.objective === 0).length]]
        : [["no OptalCP solution", rows.filter(r => r.ref_failed).length]])
    : [["instances", rows.length], ["below best known", cnt("improves")],
       ["equal to best known", cnt("equals")], ["above best known", cnt("above")]]
      .concat(own.length ? [["scaling set schedules", own.length]] : []))
    .map(([k, val]) => `<div class="tile"><div class="k">${k}</div><div class="v">${val}</div></div>`).join("");
  // one card per family, stacked; the search and the result filter apply to all of them, each card sorts on its own
  const ORDER = ["Fisher, Thompson", "Lawrence", "Adams, Balas, Zawack", "Applegate, Cook", "Storer, Wu, Vaccari",
                 "Yamada, Nakano", "Taillard", "Demirkol", "Da Col & Teppan (tai)",
                 "Brandimarte", "Chambers, Barnes", "Dauzère-Pérès, Paulli", "Behnke, Geiger", "Fattahi, Mehrabad, Jolai",
                 "Kacem, Hammadi, Borne", "Hurink, Jurisch, Thole · sdata", "Hurink, Jurisch, Thole · edata",
                 "Hurink, Jurisch, Thole · rdata", "Hurink, Jurisch, Thole · vdata", "SFJS · edata", "SFJS · rdata", "SFJS · vdata",
                 "SFJS with setup times · edata", "SFJS with setup times · rdata",
                 "Job shop with due dates · Lawrence's instances (literature: Essafi et al. 2008)",
                 "Job shop with due dates · Squares below 100 x 100", "Job shop with due dates · Squares above 100 x 100",
                 "Job shop with due dates · Shapes", "Job shop with due dates · More jobs than machines",
                 "Job shop with due dates · Wide processing times (1..1000)",
                 "Work centre set · Total weighted tardiness", "Work centre set · Weighted number of late jobs",
                 "Work centre set · Maximum lateness", "Work centre set · Tardiness + 5 × total setup time (weighted sum)",
                 "Work centre set · Late jobs first, then tardiness (strict order)",
                 "Work centre set · Larger of tardiness and 8 × total setup time (weighted maximum)",
                 "Shop calendars · One calendar for the whole plant", "Shop calendars · A bottleneck on three shifts",
                 "Shop calendars · Downtimes on half of the machines", "Shop calendars · A downtime on every machine",
                 "Shop calendars · Machines that run unattended", "Shop calendars · Different shifts per work centre",
                 "Shop calendars · Small shops with tighter due dates", "Shop calendars · Known optimum: proven shops side by side",
                 "Shop calendars · Known optimum 0: planned first, due dates from the plan"];
  const fams = [...new Set(rows.map(r => r.family))]
    .sort((a, b) => ((ORDER.indexOf(a) + 1) || 99) - ((ORDER.indexOf(b) + 1) || 99) || a.localeCompare(b));
  document.getElementById("foot").insertAdjacentHTML("beforeend", ` Generated ${esc(data.generated)}.`);
  // (two lines per cell, so everything fits without scrolling sideways; a header sorts by its cell's first line)
  const cols = [["instance", "instance", ""], CAL ? ["objective", "days late", "n"] : SWC ? ["objective", "objective", "n"] : DUE ? ["objective", "weighted tardiness", "n"] : ["makespan", "makespan", "n"],
                [CAL ? "diff" : "gap", "result", ""],
                ["time_to_best", "time to best", "n"], ["system", "run", ""], ["date", "date", ""]];
  const st = { q: "", ver: "" };
  const box = document.getElementById("fams");
  const cards = fams.map((f, i) => {
    const mine = rows.filter(r => r.family === f);
    const c = k => mine.filter(r => verdict(r)[0] === k).length;
    const parts = [["improves", "below"], ["equals", "equal"], ["above", "above"]].filter(([k]) => c(k))
      .map(([k, t]) => `<span class="${k}">${c(k)} ${t}</span>`).join(" · ");
    box.insertAdjacentHTML("beforeend", `<section class="card fam" id="fam${i}">
      <div class="fhead"><h2>${esc(f)}</h2><span class="fsum">${mine.length} instance${mine.length > 1 ? "s" : ""} · ${parts}</span></div>
      <div class="tbox"><table><thead><tr>${cols.map(([k, t, cl]) => `<th data-k="${k}" class="${cl}">${t}</th>`).join("")}<th></th></tr></thead>
      <tbody></tbody></table></div></section>`);
    const el = document.getElementById(`fam${i}`);
    return { el, mine, sort: null, dir: 1 };
  });
  const row = r => {
    const [cls, label] = verdict(r);
    const name = r.gantt ? `<a href="schedule.html?i=${encodeURIComponent(r.instance)}${F ? "&p=" + PROBLEM : ""}">${esc(r.instance)}</a>` : esc(r.instance);
    const iurl = r.instance_url || `instances/${encodeURIComponent(r.instance)}.txt`;
    const surl = r.solution_url || `solutions/${encodeURIComponent(r.instance)}.json`;
    const refl = r.ref ? `<span title="${esc(r.ref)}">OptalCP</span>` : "best known";
    const gap = r.gap == null ? "–" : (r.gap > 0 ? "+" : "") + r.gap.toFixed(2) + " %";
    const tt = r.time_exact ? "when the run first reached this value"
                            : "first checkpoint of the run that shows it (the exact time was not recorded)";
    if (CAL) return `<tr><td>${name}<div class="sub">${r.jobs} × ${r.machines} · ${num(r.operations)} ops</div></td>`
      + `<td class="n">${num(r.objective)}<div class="sub">${r.ref && !r.ref_failed ? `<span title="${esc(r.ref)}">OptalCP</span> ${num(r.ub)} · ` : ""}`
      + `${r.optimum != null ? `optimum ${num(r.optimum)}` : `LB ${num(r.lb)}`}</div></td>`
      + `<td><span class="chip ${cls}">${label}</span><div class="sub">${r.objective === r.optimum ? "optimal · " : r.diff ? `${r.diff > 0 ? "+" : "−"}${num(Math.abs(r.diff))} · ` : ""}`
      + `${r.late_jobs} of ${r.jobs} jobs late</div></td>`
      + `<td class="n" title="${tt}">${secs(r.time_to_best, r.time_exact)}<div class="sub">of ${secs(r.run_seconds, true)}</div></td>`
      + `<td title="${esc(r.system)}&#10;${esc(r.solver)}">${esc(gpuName(r.system))}<div class="sub">${esc(r.solver_short || r.solver)}</div></td>`
      + `<td>${esc(r.date)}</td>`
      + `<td class="dl"><a href="${esc(r.solution_url)}" download title="machine, setup and run times of every operation (JSON)">schedule</a>`
      + `<div class="sub"><a href="${esc(r.instance_url)}" download title="the shop (JSON, see the README)">instance</a></div></td></tr>`;
    if (SWC) return `<tr><td><a href="schedule.html?i=${encodeURIComponent(r.key)}&p=swc">${esc(r.instance)}</a><div class="sub">${r.jobs} × ${r.machines} · ${num(r.operations)} ops</div></td>`
      + `<td class="n">${esc(r.objective_text)}<div class="sub">${r.ref_failed ? "OptalCP: no solution" : r.ub == null ? "no OptalCP run" : `<span title="${esc(r.ref)}">OptalCP</span> ${r.ub_text ? esc(r.ub_text) : num(r.ub)}`}</div></td>`
      + `<td><span class="chip ${cls}">${label}</span><div class="sub">${r.gap == null ? "" : gap + " · "}${r.late_jobs} of ${r.jobs} jobs late</div></td>`
      + `<td class="n" title="${tt}">${secs(r.time_to_best, r.time_exact)}<div class="sub">of ${secs(r.run_seconds, true)}</div></td>`
      + `<td title="${esc(r.system)}&#10;${esc(r.solver)}">${esc(gpuName(r.system))}<div class="sub">${esc(r.solver_short || r.solver)}</div></td>`
      + `<td>${esc(r.date)}</td>`
      + `<td class="dl"><a href="${esc(r.solution_url)}" download title="chosen machine option and start time of every operation, job by job">schedule</a>`
      + `<div class="sub"><a href="${esc(r.instance_url)}" download title="the instance (JSON, see the README)">instance</a></div></td></tr>`;
    if (DUE) return `<tr><td>${name}<div class="sub">${r.jobs} × ${r.machines} · ${tight(r)}</div></td>`
      + `<td class="n">${num(r.objective)}<div class="sub"><span title="${esc(r.ub_source || "")}">${refl}</span> ${num(r.ub)} · LB ${num(r.lb)}</div></td>`
      + `<td><span class="chip ${cls}">${label}</span><div class="sub">${r.gap == null ? "" : gap + " · "}${r.late_jobs} of ${r.jobs} jobs late</div></td>`
      + `<td class="n" title="${tt}">${secs(r.time_to_best, r.time_exact)}<div class="sub">of ${secs(r.run_seconds, true)}</div></td>`
      + `<td title="${esc(r.system)}&#10;${esc(r.solver)}">${esc(gpuName(r.system))}<div class="sub">${esc(r.solver_short || r.solver)}</div></td>`
      + `<td>${esc(r.date)}</td>`
      + `<td class="dl"><a href="${esc(surl)}" download title="start time of every operation, job by job">schedule</a>`
      + `<div class="sub"><a href="${esc(r.instance_url)}" download title="due date and weight of every job, in the order of the base instance">due dates</a>`
      + ` · <a href="${esc(r.base_url)}" download title="the base instance: jobs and machines, then per job machine / duration pairs (machines from 0)">base</a></div></td></tr>`;
    return `<tr><td>${name}<div class="sub">${r.jobs} × ${r.machines}${F ? ` · ${num(r.operations)} ops` : ""}</div></td>`
      + `<td class="n">${num(r.makespan)}<div class="sub">${refl} ${num(r.ub)} · LB ${num(r.lb)}</div></td>`
      + `<td><span class="chip ${cls}">${label}</span><div class="sub">gap ${gap}</div></td>`
      + `<td class="n" title="${tt}">${secs(r.time_to_best, r.time_exact)}<div class="sub">of ${secs(r.run_seconds, true)}</div></td>`
      + `<td title="${esc(r.system)}&#10;${esc(r.solver)}">${esc(gpuName(r.system))}<div class="sub">${esc(r.solver_short || r.solver)}</div></td>`
      + `<td>${esc(r.date)}</td>`
      + `<td class="dl"><a href="${esc(iurl)}" download title="${F ? "the instance in the .fjs format (machines from 1)" : "the instance: jobs and machines, then per job machine / duration pairs (machines from 0)"}">instance</a>`
      + `<div class="sub"><a href="${esc(surl)}" download title="${F ? "machine (from 1) and start time of every operation, job by job" : "schedule in ScheduleOpt's format"}">schedule</a>`
      + (r.setup_url ? ` · <a href="${esc(r.setup_url)}" download title="the setup times: one point per job; the setup between two jobs is the city-block distance of their points">setups</a>` : "")
      + `</div></td></tr>`;
  };
  const fill = () => {
    const q = st.q.toLowerCase();
    let shown = 0;
    for (const c of cards) {
      let list = c.mine.filter(r => (!q || r.instance.toLowerCase().includes(q)) && (!st.ver || verdict(r)[0] === st.ver));
      if (c.sort) {
        const key = r => r[c.sort];
        list = list.slice().sort((a, b) => {
          if (c.sort === "instance") return NAT.compare(a.instance, b.instance) * c.dir;  // (dmu41 .. dmu80, ta01 .. ta80)
          const x = key(a), y = key(b); if (x == null) return 1; if (y == null) return -1;
          return (x < y ? -1 : x > y ? 1 : 0) * c.dir; });
      }
      c.el.hidden = list.length === 0;
      c.el.querySelector("tbody").innerHTML = list.map(row).join("");
      c.el.querySelectorAll("th[data-k]").forEach(th => th.textContent = th.textContent.replace(/ [▲▼]$/, "")
        + (c.sort === th.dataset.k ? (c.dir > 0 ? " ▲" : " ▼") : ""));
      shown += list.length;
    }
    document.getElementById("count").textContent = `${shown} of ${rows.length}`;
  };
  if (CAL) siteCal(data); else if (SWC) siteSwc(data); else if (DUE) siteSdd(v, rows); else if (SETUPS) siteSetups(); else if (F) siteSfjs(v, rows); else siteSjs(v);
  document.getElementById("q").addEventListener("input", e => { st.q = e.target.value; fill(); });
  document.getElementById("ver").addEventListener("change", e => { st.ver = e.target.value; fill(); });
  for (const c of cards) c.el.querySelectorAll("th[data-k]").forEach(th => th.addEventListener("click", () => {
    c.dir = c.sort === th.dataset.k ? -c.dir : 1; c.sort = th.dataset.k; fill(); }));
  fill();
}

// ---------------------------------------------------------------- SJS: our own instance set (downloads only)
// (an introduction card with the whole-set downloads, then one card per group listing every instance)
async function siteSjs(v) {
  let d;
  try { d = await (await fetch(`data/sjs.json?v=${v}`)).json(); } catch (e) { return; }
  const mb = b => b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const box = document.getElementById("sjs");
  box.innerHTML = `<section class="card"><div class="fhead"><h2>schweminOPT Job Shop Scaling set (SJS, 2026)</h2>`
    + `<span class="fsum">${d.instances} instances, 3 per size · no schedules yet</span></div>`
    + `<p class="lead">Our own instances for measuring solvers across sizes and shapes, from Taillard's generator: `
    + `every instance can be regenerated from its two seeds. Same text format as above (gzip-compressed from 50,000 `
    + `operations).</p><p class="links"><a href="sjs/SJS2026.zip" download>whole set (zip, ${mb(d.zip_bytes)})</a> · `
    + `<a href="sjs/sjs_seeds.csv" download>seeds</a> · <a href="sjs/checksums.sha256" download>checksums</a> · `
    + `<a href="sjs/README.md">README</a></p></section>`;
  for (const g of [...new Set(d.sizes.map(s => s.group))]) {
    const sizes = d.sizes.filter(s => s.group === g);
    const n = sizes.reduce((a, s) => a + s.files.length, 0);
    const rows = sizes.flatMap(s => s.files.map(f =>
      `<tr><td>${esc(f.name)}<div class="sub">${s.jobs} × ${s.machines}</div></td>`
      + `<td class="n">${num(s.operations)}<div class="sub">times 1..${s.dmax}</div></td>`
      + `<td class="n">${f.time_seed}<div class="sub">${f.machine_seed}</div></td>`
      + `<td class="dl"><a href="${esc(f.file)}" download>instance</a><div class="sub">${mb(f.bytes)}</div></td></tr>`)).join("");
    box.insertAdjacentHTML("beforeend", `<section class="card"><div class="fhead"><h2>SJS · ${esc(g)}</h2>`
      + `<span class="fsum">${n} instances · ${sizes.map(s => `${s.jobs} × ${s.machines}`).join(", ")}</span></div>`
      + `<div class="tbox"><table class="sjst"><thead><tr><th>instance</th><th class="n">operations</th>`
      + `<th class="n">time seed<div class="sub">machine seed</div></th><th>download</th></tr></thead>`
      + `<tbody>${rows}</tbody></table></div></section>`);
  }
}

// ---------------------------------------------------------------- SFJS: our flexible scaling set (downloads)
async function siteSfjs(v, rows) {
  let d;
  try { d = await (await fetch(`data/sfjs.json?v=${v}`)).json(); } catch (e) { return; }
  const mb = b => b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const have = new Set(rows.map(r => r.instance));
  const box = document.getElementById("sjs");
  // (the set's description goes above its result tables; without any, where the downloads are)
  const first = [...document.querySelectorAll("#fams .fam")].find(el => el.querySelector("h2").textContent.startsWith("SFJS"));
  const intro = `<section class="card"><div class="fhead"><h2>schweminOPT Flexible Job Shop Scaling set (SFJS, 2026)</h2>`
    + `<span class="fsum">${d.instances} instances · ${d.files.filter(f => have.has(f.name)).length} with a schedule below</span></div>`
    + `<p class="lead">Our own instances for measuring solvers across sizes and shapes: instances of our job shop scaling `
    + `set (SJS, see the job shop tab) with machine options per operation in the manner of Hurink, Jurisch and Thole's `
    + `edata and rdata sets, from 2,500 to 490,000 operations. Version 3: the 108 instances that two trivial lower bounds `
    + `(the longest job, and all work divided by the machines) do not close, 24 of them on sizes with more jobs than `
    + `machines, added on 2026-11-22; version 1 also had high-flexibility and `
    + `machine-rich instances, which those bounds solve. The .fjs format as above (gzip-compressed from `
    + `50,000 operations).</p>`
    + `<p class="lead"><b>How the comparison with OptalCP is run.</b> Both solvers get the same wall-clock time on the `
    + `same desktop PC. Our schedule is from one run of the GPU solver, 600 s on an AMD Radeon RX 6700 XT for most `
    + `instances; every row below shows its own run time and hardware. The OptalCP value is from one run of OptalCP `
    + `2026.11.0 (preview edition) with its default search settings, 600 s and 12 threads on an AMD Ryzen 7 5700X. `
    + `There is one run per instance and solver, so differences below about 2 % are within what another seed can `
    + `change. The instances are our own, and OptalCP was not tuned for them. A row is marked `
    + `"below OptalCP" where our schedule is shorter than OptalCP's, "above OptalCP" where OptalCP's is shorter.</p><p class="links"><a href="sfjs/sfjs_v3.csv" download>instance list with bounds</a> · `
    + `<a href="sfjs/sfjs_seeds.csv" download>seeds</a> · <a href="sfjs/checksums.sha256" download>checksums</a> · `
    + `<a href="sfjs/README.md">README</a></p></section>`;
  if (first) first.insertAdjacentHTML("beforebegin", intro); else box.innerHTML = intro;
  const KIND = { edata: "1.15 machines per operation on average", rdata: "2 machines per operation on average",
                 vdata: "half the machines per operation on average" };
  for (const k of ["edata", "rdata", "vdata"]) {
    const files = d.files.filter(f => f.kind === k && !have.has(f.name));  // (a result row has the download)
    if (!files.length) continue;
    const body = files.map(f =>
      `<tr><td>${esc(f.name)}<div class="sub">${f.jobs} × ${f.machines}</div></td>`
      + `<td class="n">${num(f.operations)}<div class="sub">${num(f.options)} options</div></td>`
      + `<td class="n">${num(f.lb)}</td>`
      + `<td class="dl"><a href="${esc(f.file)}" download>instance</a><div class="sub">${mb(f.bytes)}</div></td></tr>`).join("");
    box.insertAdjacentHTML("beforeend", `<section class="card"><div class="fhead"><h2>SFJS · ${k}, without a schedule yet</h2>`
      + `<span class="fsum">${files.length} instance${files.length > 1 ? "s" : ""} · ${KIND[k]}</span></div>`
      + `<div class="tbox"><table class="sjst"><thead><tr><th>instance</th><th class="n">operations</th>`
      + `<th class="n">trivial lower bound</th><th>download</th></tr></thead>`
      + `<tbody>${body}</tbody></table></div></section>`);
  }
}

// ---------------------------------------------------------------- SDD: our due date set (its own tab)
// (an introduction card above the result tables, then the instances without a schedule: job shop, the two flexible kinds)
async function siteSdd(v, rows) {
  let d;
  try { d = await (await fetch(`data/sdd.json?v=${v}`)).json(); } catch (e) { return; }
  const mb = b => b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const count = p => d.bases.filter(b => b.problem === p).length * 4;
  const have = new Set(rows.map(r => r.instance));
  const box = document.getElementById("sjs");
  // (the literature's set comes first, with its own introduction; this one stands above our set's first table)
  const first = [...document.querySelectorAll("#fams .fam")].find(el => !el.querySelector("h2").textContent.includes("Lawrence"));
  const intro = `<section class="card"><div class="fhead"><h2>schweminOPT Due Date Scaling set (SDD, 2026)</h2>`
    + `<span class="fsum">${d.instances} instances · ${count("jobshop")} job shop, ${count("flexible_jobshop")} `
    + `flexible job shop · ${have.size} with a schedule below</span></div>`
    + `<p class="lead">The base instances are instance 1 of every size of our two scaling sets (SJS on the job shop `
    + `tab, SFJS edata and rdata on the flexible job shop tab), unchanged, each with due dates at four levels of `
    + `tightness, from 2,500 to 490,000 operations. Version 2 adds sizes with more jobs than machines: ten for the `
    + `job shop (100 to 500 jobs on 20, 50 and 100 machines) and the eight of them the flexible set lists.</p>`
    + `<p class="lead"><b>Due dates and weights.</b> With p the work of a job (every operation at its shortest `
    + `duration) and H the reference makespan of the base instance, a makespan a search found, frozen with this `
    + `version: due = p + floor(tau × (H − p)). At tau 0.5 (+dd50) nearly every job is late, 0.7 (+dd70) is medium, `
    + `0.9 (+dd90) loose; at 1.05 (+dd105) a schedule without a late job exists, so the optimum is 0. The first 20 % `
    + `of the jobs weigh 4, the next 60 % 2, the last 20 % 1 (Singer and Pinedo). No release dates.</p>`
    + `<p class="lead"><b>Format.</b> An instance is its base file (the "base instance" download, unchanged) plus a `
    + `JSON file with the due date and the weight of every job, in the order of the base file.</p>`
    + `<p class="lead"><b>How the comparison with OptalCP is run.</b> Both solvers get the same model and the same `
    + `wall-clock time on the same desktop PC: one run of the GPU solver, 600 s on an AMD Radeon RX 6700 XT, and one `
    + `run of OptalCP 2026.11.0 (preview edition) with its default search settings, 600 s and 12 threads on an AMD `
    + `Ryzen 7 5700X. Either solver stops early at the value 0. On about half of the instances the two ran at the same `
    + `time; on the others OptalCP's run is from an earlier day. There is one run per instance and solver, so small `
    + `differences are within what another seed can change. The instances are our own, and OptalCP was not tuned `
    + `for them. A row is marked "below OptalCP" where our schedule's weighted tardiness is lower than OptalCP's, `
    + `"above OptalCP" where OptalCP's is lower; the gap is (ours − OptalCP's) / OptalCP's and is left out where `
    + `OptalCP's value is 0. Job shop sizes from 200 × 300 upwards and the flexible instances have no schedule `
    + `here: the GPU solver's due date search does not cover them yet. In a Gantt chart the operations of late jobs `
    + `are highlighted.</p>`
    + `<p class="links"><a href="sdd/SDD2026.zip" download>all due dates (zip, ${mb(d.zip_bytes)})</a> · `
    + `<a href="sdd/sdd.csv" download>instance list</a> · <a href="sdd/reference_makespans.csv" download>reference makespans</a> · `
    + `<a href="sdd/checksums.sha256" download>checksums</a> · <a href="sdd/README.md">README</a></p></section>`;
  if (first) first.insertAdjacentHTML("beforebegin", intro); else box.innerHTML = intro;
  const lit = rows.filter(r => r.factor);
  const litCard = [...document.querySelectorAll("#fams .fam")].find(el => el.querySelector("h2").textContent.includes("Lawrence"));
  if (litCard) {
    const n = k => lit.filter(r => verdict(r)[0] === k).length;
    litCard.insertAdjacentHTML("beforebegin", `<section class="card"><div class="fhead"><h2>The literature's set: `
      + `Lawrence's instances with due dates</h2><span class="fsum">${lit.length} instances · ${n("improves")} below, `
      + `${n("equals")} equal to, ${n("above")} above the best known value</span></div>`
      + `<p class="lead">The largest set with published values for the job shop with total weighted tardiness: `
      + `Lawrence's la01 to la40 (10 × 5 to 30 × 10 and 15 × 15) with the due dates and weights of Singer and Pinedo `
      + `(1998), as used by Essafi, Mati and Dauzère-Pérès (2008). The due date of a job is floor(f × its total `
      + `processing time) with f = 1.3, 1.5 or 1.6 (the suffix +wt1.3 and so on); the first 20 % of the jobs weigh 4, `
      + `the next 60 % 2, the last 20 % 1. The base instances are the files of the job shop tab.</p>`
      + `<p class="lead"><b>The reference.</b> "Best known" is the lowest value we know of: the best value published `
      + `up to 2017 (table 8 of Bierwirth and Kuhpfahl, European Journal of Operational Research 261, 2017, which `
      + `collects the earlier papers), or a lower value from our own runs of OptalCP 2026.11.0 (60 s and 300 s, 12 `
      + `threads); hover over "best known" in a row for its source. The lower bound is OptalCP's, and equals the value `
      + `where OptalCP proved it optimal. We have not checked every paper published since 2017, so a row marked `
      + `"below best known" means below these references, not a confirmed record.</p>`
      + `<p class="lead"><b>The runs.</b> One run of the GPU solver per instance on an AMD Radeon RX 6700 XT, 60 s, or `
      + `300 s where the 60 s run stayed above the reference; the table shows the better checked schedule.</p></section>`);
  }
  const groups = [["jobshop", "", "Job shop", ""],
                  ["flexible_jobshop", "edata", "Flexible job shop · edata", "1.15 machines per operation on average"],
                  ["flexible_jobshop", "rdata", "Flexible job shop · rdata", "2 machines per operation on average"]];
  for (const [p, k, title, note] of groups) {
    const mine = d.bases.filter(b => b.problem === p && b.kind === k)
      .map(b => ({ ...b, levels: b.levels.filter(l => !have.has(l.name)) })).filter(b => b.levels.length);  // (a result row has the downloads)
    if (!mine.length) continue;
    const n = mine.reduce((a, b) => a + b.levels.length, 0);
    const body = mine.flatMap(b => b.levels.map(l =>
      `<tr><td>${esc(l.name)}<div class="sub">${b.jobs} × ${b.machines} · tau ${(l.level / 100).toFixed(2)}</div></td>`
      + `<td class="n">${num(b.operations)}</td><td class="n">${num(b.reference_makespan)}</td>`
      + `<td class="dl"><a href="${esc(l.file)}" download>due dates</a>`
      + `<div class="sub"><a href="${esc(b.base_file)}" download>base instance</a></div></td></tr>`)).join("");
    box.insertAdjacentHTML("beforeend", `<section class="card"><div class="fhead"><h2>${title}, without a schedule yet</h2>`
      + `<span class="fsum">${n} instance${n > 1 ? "s" : ""} · ${mine.length} base instance${mine.length > 1 ? "s" : ""}${note ? " · " + note : ""}</span></div>`
      + `<div class="tbox"><table class="sjst"><thead><tr><th>instance</th><th class="n">operations</th>`
      + `<th class="n">reference makespan</th><th>download</th></tr></thead>`
      + `<tbody>${body}</tbody></table></div></section>`);
  }
}

// ---------------------------------------------------------------- SFJS with setup times: what the instances are
function siteSetups() {
  const first = document.querySelector("#fams .fam");
  const intro = `<section class="card"><div class="fhead"><h2>SFJS with sequence-dependent setup times (+set1)</h2>`
    + `<span class="fsum">the 84 instances of the flexible scaling set, each with one setup matrix</span></div>`
    + `<p class="lead"><b>The instances.</b> Every instance of our flexible scaling set (SFJS version 2, see the flexible `
    + `job shop tab) with setup times added by a seeded rule: every job is a product with a point on an integer grid, `
    + `and the setup between two operations that directly follow each other on a machine is the city-block distance `
    + `of their jobs' points, |x<sub>a</sub> − x<sub>b</sub>| + |y<sub>a</sub> − y<sub>b</sub>| (so it keeps the triangle `
    + `inequality, and is 0 between operations of one job). The same points hold on every machine; there is no setup `
    + `before a machine's first operation. The grid is sized so that the mean setup is about half the mean processing `
    + `time. The "setups" download of a row has the points; the "instance" download is the unchanged .fjs file.</p>`
    + `<p class="lead"><b>How the comparison with OptalCP is run.</b> Both solvers get the same model and the same `
    + `wall-clock time on the same desktop PC: one run of the GPU solver, 600 s on an AMD Radeon RX 6700 XT, and one `
    + `run of OptalCP 2026.11.0 with its default search settings, 600 s and 12 threads on an AMD Ryzen 7 5700X (32 GB), `
    + `limited to 20 GB of memory. On the 500 × 500 and 700 × 700 instances OptalCP ended without a solution (out of `
    + `memory); those rows are marked "no OptalCP solution" and show only the trivial lower bound of the instance `
    + `without setups. There is one run per instance and solver, so differences below about 2 % are within what `
    + `another seed can change. The instances are our own, and OptalCP was not tuned for them. A row is marked `
    + `"below OptalCP" where our schedule is shorter than OptalCP's, "above OptalCP" where OptalCP's is shorter.</p></section>`;
  if (first) first.insertAdjacentHTML("beforebegin", intro); else document.getElementById("sjs").innerHTML = intro;
}

// ---------------------------------------------------------------- SWC: the work centre set (its own tab)
// (an introduction above the result tables; below them one card per Pareto front with its points, then the files)
function frontPlot(f) {
  const W = 640, H = 300, L = 70, R = 16, T = 14, B = 40;
  const all = f.points.concat(f.optalcp);
  const x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0]));
  const y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1]));
  // (an axis is logarithmic where its values span more than a factor of eight: a front's far ends would flatten the rest)
  const lx = x0 > 0 && x1 / x0 > 8, ly = y0 > 0 && y1 / y0 > 8;
  const f1 = (v, a, b, lg) => lg ? Math.log(v / a) / Math.log(b / a) : (v - a) / Math.max(1, b - a);
  const x = t => L + (W - L - R) * f1(t, x0, x1, lx), y = s => H - B - (H - T - B) * f1(s, y0, y1, ly);
  const ticks = (a, b, lg) => [0, 1, 2, 3, 4].map(i => Math.round(lg ? a * (b / a) ** (i / 4) : a + i * (b - a) / 4));
  const tick = (a, b) => ticks(a, b, a === x0 && b === x1 ? lx : ly);
  let g = `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" class="pbox"/>`;
  for (const t of tick(x0, x1)) g += `<line x1="${x(t)}" y1="${T}" x2="${x(t)}" y2="${H - B}" class="pgrid"/><text x="${x(t)}" y="${H - B + 14}" text-anchor="${t === x1 ? "end" : t === x0 ? "start" : "middle"}">${num(t)}</text>`;
  for (const s of tick(y0, y1)) g += `<line x1="${L}" y1="${y(s)}" x2="${W - R}" y2="${y(s)}" class="pgrid"/><text x="${L - 6}" y="${y(s) + 4}" text-anchor="end">${num(s)}</text>`;
  g += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle" class="pax">total weighted tardiness${lx ? " (logarithmic)" : ""}</text>`
    + `<text transform="translate(13 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" class="pax">total setup time${ly ? " (logarithmic)" : ""}</text>`;
  for (const [t, s] of f.optalcp) g += `<rect x="${x(t) - 4}" y="${y(s) - 4}" width="8" height="8" class="popt"><title>OptalCP: tardiness ${num(t)}, setup time ${num(s)}</title></rect>`;
  for (const [t, s, key] of f.points.filter(p => !p[2])) g += `<circle cx="${x(t)}" cy="${y(s)}" r="2.6" class="ppt"><title>tardiness ${num(t)}, setup time ${num(s)}</title></circle>`;
  for (const [t, s, key] of f.points.filter(p => p[2])) g += `<a href="schedule.html?i=${encodeURIComponent(key)}&p=swc"><circle cx="${x(t)}" cy="${y(s)}" r="5" class="ppick"><title>tardiness ${num(t)}, setup time ${num(s)}: open the schedule</title></circle></a>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="plot" role="img" aria-label="Pareto front of ${esc(f.instance)}">${g}</svg>`;
}
function siteSwc(d) {
  const mb = b => b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const first = document.querySelector("#fams .fam"), box = document.getElementById("sjs");
  const intro = `<section class="card"><div class="fhead"><h2>schweminOPT Work Centre set (SWC, 2026)</h2>`
    + `<span class="fsum">${d.set.length} instances · 100 × 20 to 1000 × 100 · ${num(Math.min(...d.set.map(f => f.operations)))} to ${num(Math.max(...d.set.map(f => f.operations)))} operations</span></div>`
    + `<p class="lead"><b>What the set is.</b> Benchmark sets from the literature let every job visit every machine. `
    + `In a shop a job visits a few work centres, can run on any of a centre's similar machines, and a machine needs a `
    + `changeover when the product changes. These instances have that shape. Machines are grouped into work centres `
    + `in the order of the process, each with machines in proportion to its share of the work. Jobs are orders of a `
    + `product family: a family has a route through 3 to 10 centres and a base time per step, a job a lot size. An `
    + `operation runs on one of the machines of its centre (1.9 to 2.7 options on average). In six centres of ten a `
    + `machine needs a changeover between jobs of different families, none within a family. Four jobs in ten are in `
    + `the shop at the start, the others arrive later; every job has a due date and a weight of 4, 2 or 1.</p>`
    + `<p class="lead"><b>The objectives.</b> One section per objective below: the total weighted tardiness (sum of `
    + `weight × max(0, end − due date)), the weighted number of late jobs, the maximum lateness (the largest end − due `
    + `date), tardiness plus five times the total setup time as one weighted sum, and a strict order (as few late jobs `
    + `as possible first, then as little tardiness as possible). Further down, the Pareto fronts of tardiness against `
    + `total setup time: many schedules from one run, none better than another on both.</p>`
    + `<p class="lead"><b>How the comparison with OptalCP is run.</b> Both solvers get the same model and the same `
    + `wall-clock time on the same desktop PC, at the same time: one run of the GPU solver on an AMD Radeon RX 6700 XT `
    + `(600 s for the tardiness, 300 s for the others) and one run of OptalCP 2026.11.0 (preview edition) with its `
    + `default search settings and 12 threads on an AMD Ryzen 7 5700X. There is one run per instance, objective and `
    + `solver, so differences of a few percent are within what another seed can change. The instances are our own, `
    + `and OptalCP was not tuned for them; its lower bounds are far from its solutions here, so no value below is `
    + `known to be near the optimum. Schedules exist for instance 1 of every size so far.</p>`
    + `<p class="links"><a href="swc/README.md">README (format)</a> · <a href="swc/swc_index.csv" download>instance list</a> · `
    + `<a href="swc/checksums.sha256" download>checksums</a> · <a href="swc/generate.py" download>generator</a></p></section>`;
  if (first) first.insertAdjacentHTML("beforebegin", intro); else box.innerHTML = intro;
  if (d.fronts.length) box.insertAdjacentHTML("beforeend", `<section class="card"><div class="fhead"><h2>Pareto fronts: tardiness against setup time</h2>`
    + `<span class="fsum">${d.fronts.length} instance${d.fronts.length > 1 ? "s" : ""} · one run of 300 s each</span></div>`
    + `<p class="lead">Each dot is one checked schedule of a single run that searched many trade-offs at once; no dot is `
    + `better than another in both objectives. The larger dots open a schedule's Gantt chart. Squares, where shown, are `
    + `runs of OptalCP on single weightings of the two objectives (six runs sharing the 12 threads, 300 s). The `
    + `download has the schedules of the front.</p></section>`);
  for (const f of d.fronts) {
    const t = f.points.map(p => p[0]), s = f.points.map(p => p[1]);
    box.insertAdjacentHTML("beforeend", `<section class="card"><div class="fhead"><h2>${esc(f.instance)} · front</h2>`
      + `<span class="fsum">${f.jobs} × ${f.machines} · ${num(f.operations)} ops · ${f.points.length} schedules · tardiness ${num(Math.min(...t))} to ${num(Math.max(...t))} · setup time ${num(Math.min(...s))} to ${num(Math.max(...s))}</span></div>`
      + frontPlot(f)
      + `<p class="links"><a href="${esc(f.solution_url)}" download>schedules of the front (${f.schedules_in_download} of ${f.points.length})</a> · `
      + `<a href="${esc(f.instance_url)}" download>instance</a> · ${esc(gpuName(f.system))}, ${f.run_seconds} s, ${esc(f.date)}</p></section>`);
  }
  const body = d.set.map(f => `<tr><td>${esc(f.name)}<div class="sub">${f.jobs} × ${f.machines} · ${f.centres} centres · ${f.families} families</div></td>`
    + `<td class="n">${num(f.operations)}<div class="sub">${f.per_job} per job</div></td>`
    + `<td class="n">${f.per_op}<div class="sub">${f.setup_centres} centres with changeovers</div></td>`
    + `<td class="dl"><a href="${esc(f.file)}" download>instance</a><div class="sub">${mb(f.bytes)}${f.has ? "" : " · no schedule yet"}</div></td></tr>`).join("");
  box.insertAdjacentHTML("beforeend", `<section class="card"><div class="fhead"><h2>All instances of the set</h2>`
    + `<span class="fsum">${d.set.length} instances · 3 per size</span></div>`
    + `<div class="tbox"><table class="sjst"><thead><tr><th>instance</th><th class="n">operations</th>`
    + `<th class="n">machines per operation</th><th>download</th></tr></thead><tbody>${body}</tbody></table></div></section>`);
}

// ---------------------------------------------------------------- shops with calendars: the set, and their Gantt chart
function siteCal(d) {
  const mb = b => b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const first = document.querySelector("#fams .fam"), box = document.getElementById("sjs");
  const big = d.set.filter(f => !f.has), none = d.rows.filter(r => r.ref_failed), mem = none.filter(r => r.ref_memory);
  const range = k => `${num(Math.min(...d.set.map(f => f[k])))} to ${num(Math.max(...d.set.map(f => f[k])))}`;
  const intro = `<section class="card"><div class="fhead"><h2>schweminOPT Calendar Shop set (SCS, 2026)</h2>`
    + `<span class="fsum">${d.set.length} shops · ${range("jobs")} jobs · ${range("machines")} machines · ${range("operations")} operations</span></div>`
    + `<p class="lead"><b>What the set is.</b> Made-up shops in the shape of a make-to-order plant. A job is an order of a `
    + `product family with a route through 2 to 8 work centres. Machines need a setup when the family changes, work stops outside `
    + `the shifts, and every job has a due date and a weight. The rules are explained <a href="#model">below</a>.</p>`
    + `<p class="lead"><b>How the comparison with OptalCP is run.</b> Both solvers get the same shop, the same objective and `
    + `the same time: 20 s up to 30 jobs, 60 s above. One run of the GPU solver on an AMD Radeon RX 6700 XT and one run of `
    + `OptalCP 2026.11.0 (preview edition) with <a href="#model">our model of the shop</a>, its default search settings and 12 threads on an AMD `
    + `Ryzen 7 5700X. The two series ran side by side on the same PC. ${none.length ? `On ${none.length} shops, the smallest with ${Math.min(...none.map(r => r.jobs))} jobs, OptalCP had `
    + `no plan when the time was up${mem.length ? `, on ${mem.length} of them because it reached its memory limit of 19 GB` : ""}: those rows are marked "no OptalCP `
    + `solution". More time or another model of the shop may well change that. ` : ""}Two runs of the GPU solver differ by 8 to 20 % on `
    + `larger shops, so smaller differences say little. The shops are our own, and OptalCP was not tuned for them. An `
    + `"optimum" was proved by OptalCP, in this run or a longer one, or is known from how the shop was made.</p>`
    + `<p class="links"><a href="scs/README.md">README (format and rules)</a> · <a href="scs/SCS2026.zip" download>${d.zip_count} shops (zip, ${mb(d.zip_bytes)})</a> · `
    + `<a href="scs/scs_index.csv" download>instance list</a> · <a href="scs/checksums.sha256" download>checksums</a></p></section>`
    + calModel();
  if (first) first.insertAdjacentHTML("beforebegin", intro); else box.innerHTML = intro;
  if (!big.length) return;
  const body = big.map(f => `<tr><td>${esc(f.instance)}<div class="sub">${f.jobs} × ${f.machines} · ${esc(f.family.split(" · ")[1])}</div></td>`
    + `<td class="n">${num(f.operations)}<div class="sub">${f.families} families</div></td>`
    + `<td class="n">${f.per_op}<div class="sub">${f.centres} work centres</div></td>`
    + `<td class="dl"><a href="${esc(f.file)}" download>instance</a><div class="sub">${mb(f.bytes)}</div></td></tr>`).join("");
  box.insertAdjacentHTML("beforeend", `<section class="card"><div class="fhead"><h2>Larger shops, without a schedule yet</h2>`
    + `<span class="fsum">${big.length} shops · packed with xz</span></div>`
    + `<div class="tbox"><table class="sjst"><thead><tr><th>instance</th><th class="n">operations</th>`
    + `<th class="n">machines per operation</th><th>download</th></tr></thead><tbody>${body}</tbody></table></div></section>`);
}
// (the rules in words, and one small plan that shows three of them; its times are those of the engine, checked with calendar_check.py)
function calModel() {
  const X = t => 84 + (t - 12) * 20.2, T = (d, h) => d * 24 + h, end = T(2, 9);   // (hours from Tuesday 00:00; the picture starts at 12:00)
  const Y = [62, 132], H = 24, out = [];
  const add = (x, y, w, h, cls, tip) => out.push(`<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" class="${cls}">${tip ? `<title>${tip}</title>` : ""}</rect>`);
  const text = (x, y, s, cls = "", anchor = "start") => out.push(`<text x="${x.toFixed(1)}" y="${y}" class="${cls}" text-anchor="${anchor}">${s}</text>`);
  const no = (x, y, n) => out.push(`<circle cx="${x.toFixed(1)}" cy="${y}" r="9" class="mno"/><text x="${x.toFixed(1)}" y="${y + 4}" class="mnot" text-anchor="middle">${n}</text>`);
  for (const y of Y) add(X(12), y - 24, X(end) - X(12), 58, "mday");
  for (const [a, b] of [[T(0, 22), T(1, 6)], [T(1, 22), T(2, 6)]]) for (const y of Y) add(X(a), y - 24, X(b) - X(a), 58, "mnight", "the plant is closed");
  ["Tuesday", "Wednesday", "Thursday"].forEach((s, d) => text(X(d ? T(d, 6) : 12) + (d ? 6 : 0), 14, s, "mhead"));
  for (const [d, h] of [[0, 12], [0, 18], [0, 22], [1, 12], [1, 18], [1, 22]]) text(X(T(d, h)), 30, `${h}:00`, "", d || h > 12 ? "middle" : "start");
  Y.forEach((y, m) => text(74, y + 16, `machine ${m + 1}`, "", "end"));
  const run = (m, a, b, name, cls, tip) => { add(X(a), Y[m], X(b) - X(a) - 2, H, cls, tip); if (name) text(X(a), Y[m] - 6, name, "mlab"); };
  const setup = (m, a, b, tip) => add(X(a), Y[m] + H / 4, X(b) - X(a) - 1, H / 2, "msetup", tip);
  run(0, 14, 18, "job A, step 1", "mrun", "job A, first operation: Tue 14:00 to 18:00");
  setup(0, 18, 19, "setup for job B: Tue 18:00 to 19:00");
  const b = "job B: five hours of work, Tue 19:00 to Wed 08:00";
  run(0, 19, 22, "job B", "mlate", b);
  add(X(22), Y[0] + H / 2 - 1, X(T(1, 6)) - X(22), 2, "mlate", b);
  run(0, T(1, 6), T(1, 8), "", "mlate", b);
  run(1, 13, 21.5, "job C", "mrun", "job C: Tue 13:00 to 21:30");
  setup(1, T(1, 6), T(1, 7), "setup for job A: Wed 06:00 to 07:00");
  run(1, T(1, 7), T(1, 10), "job A, step 2", "mrun", "job A, second operation: Wed 07:00 to 10:00");
  for (const d of [1, 2]) { const x = X(T(d, 6)).toFixed(1);
    out.push(`<line x1="${x}" x2="${x}" y1="20" y2="172" class="mdead"/>`); text(X(T(d, 6)), 186, `deadline, ${d === 1 ? "Wed" : "Thu"} 06:00`, "mlab", "middle"); }
  const y = Y[0] + H / 2, x1 = X(T(1, 8)) + 16, x2 = X(T(2, 6)) - 3;
  out.push(`<path d="M${x1.toFixed(1)} ${y}H${x2.toFixed(1)}m-6 -4l6 4l-6 4" class="marrow"/>`);
  text(x1 + 16, y - 7, "ready for Thursday's deadline: one day late", "mlab");
  no(X(T(1, 2)), Y[0] + H / 2, 1); no(X(T(1, 2)), Y[1] + H / 2, 2); no(x1, Y[0] + H / 2, 3);
  const rule = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<section class="card" id="model"><div class="fhead"><h2>How a shop is modelled</h2>`
    + `<span class="fsum">the rules every schedule on this page keeps</span></div>`
    + `<p class="lead"><b>What is decided.</b> Which machine runs each operation, and in which order every machine takes its work. `
    + `The times follow from that: everything starts as early as the rules allow.</p>`
    + `<div class="mfig"><svg viewBox="0 0 1000 194" role="img" aria-label="Example plan of three jobs on two machines from Tuesday noon to Thursday morning; the three numbered points are explained below">${out.join("")}</svg></div>`
    + `<div class="legend"><span><span class="sw" style="background:var(--g-op)"></span>run</span>`
    + `<span><span class="sw" style="background:var(--g-crit)"></span>run of a late job</span>`
    + `<span><span class="sw low" style="background:var(--g-setup)"></span>setup</span>`
    + `<span><span class="sw pause" style="background:var(--g-crit)"></span>run pauses</span><span><span class="sw closed"></span>plant closed</span></div>`
    + `<ol class="msteps"><li><b>A run pauses overnight.</b> Job B needs five hours and starts at 19:00. It stops when the shift ends and goes on at `
    + `06:00. The machine stays taken in between, so no other job can slip in.</li>`
    + `<li><b>A setup has to fit into the shift.</b> Machine 2 is free at 21:30, but its setup for job A takes an hour. It waits for the morning.</li>`
    + `<li><b>Lateness counts in days.</b> Job B was due at Wednesday's deadline and is done two hours after it. The next deadline is `
    + `Thursday's, so it is one day late. With weight 2 it adds 2 to the objective.</li></ol>`
    + `<dl class="mrules">`
    + rule("Machines", "A machine does one thing at a time and is taken from the start of a setup to the end of the run. Most operations can choose between machines of one work centre, which differ in speed.")
    + rule("Calendars", "Every machine has its own working times. In most groups they are the same for the whole plant; other groups add downtimes, a bottleneck on three shifts, hours in which runs go on but nobody sets up, or machines that run on unattended.")
    + rule("Setups", "The length depends on the product family before and after. A setup lies in one shift, except for operations that allow it to be split.")
    + rule("Runs", "A run starts while somebody is there and pauses when the machine's working time ends. Some operations must not be interrupted: they wait until they fit in one piece.")
    + rule("Route of a job", "The operations follow in a fixed order, and the whole order moves on together. A step can be followed by a waiting time: cooling or drying counts every minute, other waits only the plant's working hours.")
    + rule("Suppliers", "An operation at a supplier takes no machine. It counts every hour or only working days, depending on the operation.")
    + `</dl>`
    + `<p class="lead"><b>The objective: weighted days late.</b> The plant has one deadline a day, when it opens. A job is late by the calendar days `
    + `between the deadline it was due for and the first one it is ready for, times its weight (4, 2 or 1). The weekend counts: a job due at Friday's `
    + `opening and finished on Friday evening is ready for Monday's, three days late. The due dates are tight on purpose, so many shops have `
    + `no plan without a late job.</p>`
    + `<p class="lead"><b>What is left out.</b> Workers and fixtures are not limited in these shops, and an operation is never split between machines.</p>`
    + `<details class="mmore"><summary>How the two solvers see the shop</summary>`
    + `<p class="lead"><b>Our GPU solver</b> works on the machine orders. It moves operations to other places and other machines, and works out the times of a `
    + `plan step by step from the rules above. The moves are chosen with a quicker estimate, but every plan it keeps is valued by its exact times.</p>`
    + `<p class="lead"><b>OptalCP</b> gets the same rules as a constraint model, with the start times as variables. An operation has one optional interval per `
    + `machine it can run on, and exactly one is used. The intervals of a machine must not overlap. A setup is an interval of its own inside `
    + `the shifts, with a length that depends on the operation in front of it. A run is an interval that contains as many working minutes as the `
    + `operation needs, so it stretches over breaks. The days late are read from a step function of the job's end.</p>`
    + `<p class="lead"><b>The check</b> uses neither of them: a separate program reads the shop's file and the times of a schedule, `
    + `applies the rules again and computes the days late.</p></details></section>`;
}
const WEEKDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const clock = t => `${WEEKDAY[Math.floor(t / 1440) % 7]} ${String(Math.floor(t % 1440 / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}, week ${Math.floor(t / 10080) + 1}`;
const hours = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
function calInfo(d) {
  return [`weighted days late ${num(d.objective)}`, d.ref_failed ? `${d.ref}: no solution${d.ref_memory ? " (19 GB of memory used up)" : ""}` : d.ref ? `${d.ref}: ${num(d.ub)}` : "",
    d.optimum != null ? `optimum ${num(d.optimum)}` : `lower bound ${num(d.lb)}`, `${d.late_jobs} of ${d.jobs} jobs late`, `plan ends ${clock(d.makespan)}`,
    `time to best ${secs(d.time_to_best, true)}`, `run ${secs(d.run_seconds, true)}`, `${d.jobs} jobs × ${d.machines} machines in ${d.centres} work centres`,
    `${d.families} product ${d.families === 1 ? "family" : "families"}`, `${num(d.operations)} operations${d.external ? `, ${d.external} at a supplier` : ""}`,
    `<a href="${esc(d.instance_url)}" download>instance (JSON)</a>`, `<a href="${esc(d.solution_url)}" download>schedule (times per operation)</a>`];
}
// (per machine the closed times grey, downtimes hatched; a setup lower than a run; a run's pauses as a line; one column per day)
function calChart(d) {
  document.querySelector(".legend").innerHTML = `<span><span class="sw" style="background:var(--g-op)"></span>run</span>
    <span><span class="sw" style="background:var(--g-crit)"></span>run of a late job</span>
    <span><span class="sw" style="background:var(--g-job)"></span>selected job</span>
    <span><span class="sw low" style="background:var(--g-setup)"></span>setup</span>
    <span><span class="sw pause" style="background:var(--g-op)"></span>run pauses</span>
    <span><span class="sw closed"></span>nobody there</span>
    ${d.kinds.some(k => k.off.length) ? `<span><span class="sw off"></span>downtime</span>` : ""}
    <span>rows = machines, lines between work centres${d.ext.length ? ", last row = suppliers" : ""} · hover for details · click a bar to follow its job, again to clear</span>`;
  const cv = document.getElementById("gc"), box = document.getElementById("gbox"), tip = document.getElementById("tip");
  cv.setAttribute("role", "img"); cv.setAttribute("aria-label", `Gantt chart of ${d.instance}; the schedule download has every time`);
  const EXT = d.ext.length ? 1 : 0, bars = [];
  let job = null, over = null;
  const pieces = o => {   // (the parts of the run in which the machine runs)
    const k = d.kinds[d.calendar[o[2]]], out = [];
    for (const [a, b] of o[8] ? k.att : k.run) { if (b <= o[5]) continue; if (a >= o[6]) break; out.push([Math.max(a, o[5]), Math.min(b, o[6])]); }
    return out;
  };
  const parts = d.ops.map(pieces);
  const draw = () => {
    const css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
    const left = 46, right = 14, top = 26, n = d.machines + EXT, rowH = Math.max(6, Math.min(26, Math.floor(640 / n)));
    const days = Math.max(1, d.makespan / 1440);
    const W = Math.max(640, box.clientWidth - 2, left + right + Math.round(days * 44)), H = top + rowH * n + 8, dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = t => left + t * (W - left - right) / d.makespan, end = d.makespan, y = m => top + m * rowH;
    const rect = (a, b, m, c) => { if (a < end) { ctx.fillStyle = c; ctx.fillRect(x(a), y(m), x(Math.min(b, end)) - x(a), rowH); } };
    ctx.fillStyle = col("--surface"); ctx.fillRect(0, 0, W, H);
    const tile = document.createElement("canvas"); tile.width = tile.height = 6;
    const tc = tile.getContext("2d"); tc.strokeStyle = col("--g-off"); tc.lineWidth = 1.3;
    tc.beginPath(); for (const s of [-6, 0, 6]) { tc.moveTo(s, 6); tc.lineTo(s + 6, 0); } tc.stroke();
    const hatch = ctx.createPattern(tile, "repeat");
    for (let m = 0; m < d.machines; m++) {
      const k = d.kinds[d.calendar[m]];
      rect(0, end, m, col("--g-closed"));
      for (const [a, b] of k.att) rect(a, b, m, col("--surface"));
      for (const [a, b] of k.off) rect(a, b, m, hatch);
    }
    ctx.font = "11px " + col("--mono"); ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.lineWidth = 1;
    const dayW = x(1440) - x(0), week = dayW < 34;
    for (let t = 0, i = 0; t < end; t += 1440, i++) {
      if (week && i % 7) continue;
      ctx.strokeStyle = col("--line"); ctx.beginPath(); ctx.moveTo(Math.round(x(t)) + .5, top - 12); ctx.lineTo(Math.round(x(t)) + .5, H - 8); ctx.stroke();
      ctx.fillStyle = col("--muted");
      if (x(t) + 24 < W) ctx.fillText(i % 7 ? WEEKDAY[i % 7] : week ? `week ${i / 7 + 1}` : dayW > 76 ? `Mon, week ${i / 7 + 1}` : `wk ${i / 7 + 1}`, x(t) + 3, 11);
    }
    ctx.strokeStyle = col("--line");
    for (let m = 1; m <= d.machines; m++) if (m === d.machines ? EXT : d.centre[m] !== d.centre[m - 1]) {
      ctx.beginPath(); ctx.moveTo(left, y(m) + .5); ctx.lineTo(W - right, y(m) + .5); ctx.stroke(); }
    ctx.textAlign = "right"; ctx.fillStyle = col("--muted");
    for (let m = 0, every = Math.ceil(12 / rowH); m < d.machines; m += every) ctx.fillText("M" + m, left - 6, y(m) + rowH / 2);
    if (EXT) ctx.fillText("ext", left - 6, y(d.machines) + rowH / 2);
    const pad = rowH > 10 ? 2 : 1, h = rowH - 2 * pad;
    bars.length = 0;
    const shade = (j, late) => { ctx.globalAlpha = job != null && job !== j ? 0.2 : 1; return col(job === j ? "--g-job" : late ? "--g-crit" : "--g-op"); };
    d.ops.forEach((o, q) => {
      const [j, , m, ss, se, rs, en, late] = o, c = shade(j, late), by = y(m) + pad;
      if (se > ss) { ctx.fillStyle = col("--g-setup"); ctx.fillRect(x(ss), by + h * .25, Math.max(1, x(se) - x(ss)), h * .5); }
      ctx.fillStyle = c;
      if (parts[q].length > 1) ctx.fillRect(x(rs), by + h / 2 - .75, x(en) - x(rs) - 2, 1.5);
      parts[q].forEach(([a, b], i) => { const w = x(b) - x(a); ctx.fillRect(x(a), by, Math.max(1, w - (i === parts[q].length - 1 && w > 3 ? 1 : 0)), h); });
      bars.push([x(ss), by, Math.max(2, x(en) - x(ss)), h, o, null]);
    });
    for (const e of d.ext) {
      const [j, , a, b] = e, by = y(d.machines) + pad, late = d.days[j] > 0;
      ctx.fillStyle = shade(j, late); ctx.globalAlpha *= job === j ? 1 : 0.45;
      ctx.fillRect(x(a), by, Math.max(1, x(b) - x(a)), h);
      bars.push([x(a), by, Math.max(2, x(b) - x(a)), h, null, e]);
    }
    ctx.globalAlpha = 1;
    if (over) { ctx.strokeStyle = col("--fg"); ctx.lineWidth = 1.2; ctx.strokeRect(over[0], over[1] - .5, over[2], over[3] + 1); }
    if (job != null && d.deadline[job] <= end) {
      const at = x(d.deadline[job]);
      ctx.strokeStyle = col("--bad"); ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(at, top - 4); ctx.lineTo(at, H - 8); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "600 11px " + col("--mono"); const w = ctx.measureText("deadline").width;
      const tx = Math.min(W - w - 6, at + 4);
      ctx.fillStyle = col("--surface"); ctx.fillRect(tx - 2, 3, w + 4, 15); ctx.fillStyle = col("--fg"); ctx.textAlign = "left"; ctx.fillText("deadline", tx, 11);
    }
  };
  const at = e => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    for (let i = bars.length - 1; i >= 0; i--) { const [bx, by, bw, bh] = bars[i];
      if (px >= bx - 1 && px <= bx + bw + 1 && py >= by - 1 && py <= by + bh + 1) return bars[i]; }
    return null;
  };
  const same = (a, b) => (a && (a[4] || a[5])) === (b && (b[4] || b[5]));
  cv.addEventListener("mousemove", e => {
    const b = at(e);
    if (!same(b, over)) { over = b; draw(); }
    if (!b) { tip.hidden = true; return; }
    const o = b[4], x = b[5], j = o ? o[0] : x[0];
    const own = o ? `job ${j}, operation ${o[1]}\nmachine ${o[2]}, work centre ${d.centre[o[2]]}`
      + (o[4] > o[3] ? `\nsetup ${clock(o[3])} (${hours(o[4] - o[3])})` : "\nno setup") + `\nrun ${clock(o[5])} – ${clock(o[6])}` + (o[8] ? "\nsomebody must be there" : "")
      : `job ${j}, operation ${x[1]}\nat a supplier\n${clock(x[2])} – ${clock(x[3])}`;
    tip.textContent = own + `\nfamily ${d.product[j]}, weight ${d.weights[j]}\nreleased ${clock(d.release[j])}\ndeadline ${clock(d.deadline[j])}\njob ends ${clock(d.ends[j])}`
      + (d.days[j] ? `\n${d.days[j]} day${d.days[j] > 1 ? "s" : ""} late` : "\non time");
    tip.hidden = false;
    tip.style.left = Math.max(4, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = (e.clientY + 12 + tip.offsetHeight > innerHeight ? Math.max(4, e.clientY - tip.offsetHeight - 10) : e.clientY + 12) + "px";
  });
  cv.addEventListener("mouseleave", () => { tip.hidden = true; over = null; draw(); });
  cv.addEventListener("click", e => { const b = at(e), j = b && (b[4] || b[5])[0]; job = b && job !== j ? j : null; over = null; draw(); });
  window.addEventListener("resize", draw);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
  draw();
}

// ---------------------------------------------------------------- schedule page (Gantt chart)
async function siteSchedule(v) {
  const inst = new URLSearchParams(location.search).get("i") || "";
  let d;
  const F = PROBLEM !== "jsp";
  document.querySelector("header a").href = F ? "./?p=" + PROBLEM : "./";
  try { d = await (await fetch(`data/${DATA}${encodeURIComponent(inst)}.json?v=${v}`)).json(); }
  catch (e) { document.getElementById("title").textContent = `no schedule for "${inst}"`; return; }
  document.title = `${d.instance} Schedule`;
  const [cls, label] = d.verdict || d.ref_failed ? verdict(d) : ["", ""];
  document.getElementById("title").innerHTML = `${esc(d.instance)}${SWC ? ` <span class="fsum">${esc(d.what)}</span>` : ""}${!label ? "" : ` <span class="chip ${cls}" style="font-size:.8rem;vertical-align:middle">${label}</span>`}`;
  document.getElementById("sub").textContent = `${d.solver}. System: ${d.system}.${d.date ? " Run of " + d.date + "." : ""}`;
  const spans = list => list.filter(Boolean).map(x => `<span>${x.startsWith("<a") ? x : esc(x)}</span>`).join("");
  if (CAL) { document.getElementById("info").innerHTML = spans(calInfo(d)); calChart(d); return; }
  const crit = d.ops.reduce((n, o) => n + o[5], 0);
  if (DUE || SWC) document.getElementById("lcrit").textContent = "operation of a late job";
  document.getElementById("info").innerHTML = (SWC ? [d.topic === "tardiness" ? "" : `${d.what}: ${d.objective_text}`,
    d.ref_failed ? `${d.ref}: no solution` : d.ub == null ? "" : `${d.ref} ${d.ub_text || num(d.ub)}`,
    d.gap == null ? "" : `gap ${(d.gap > 0 ? "+" : "") + d.gap.toFixed(2)} %`,
    `weighted tardiness ${num(d.parts.tardiness)}`, `${d.parts.late_count} of ${d.jobs} jobs late`,
    `maximum lateness ${num(d.parts.lateness)}`, `total setup time ${num(d.parts.setup)}`, `makespan ${num(d.makespan)}`,
    `time to best ${secs(d.time_to_best, d.time_exact)}`, `run ${secs(d.run_seconds, true)}`,
    `${d.jobs} jobs × ${d.machines} machines in ${d.centres} work centres`, `${d.families} product families`,
    `${num(d.operations)} operations`, `${num(d.options)} machine options`,
    `<a href="${esc(d.instance_url)}" download>instance (JSON)</a>`,
    `<a href="${esc(d.solution_url)}" download>schedule (option and start per operation)</a>`]
    : DUE ? [`weighted tardiness ${num(d.objective)}`,
    `${d.ref || "best known"} ${num(d.ub)}${d.ub_source ? " (" + esc(d.ub_source) + ")" : ""}`, `lower bound ${num(d.lb)}`,
    d.gap == null ? "" : `gap ${(d.gap > 0 ? "+" : "") + d.gap.toFixed(2)} %`,
    `${d.late_jobs} of ${d.jobs} jobs late`, `makespan ${num(d.makespan)}`, tight(d),
    `time to best ${secs(d.time_to_best, d.time_exact)}`, `run ${secs(d.run_seconds, true)}`, `${d.jobs} jobs × ${d.machines} machines`,
    `${num(d.operations)} operations`,
    `<a href="${esc(d.instance_url)}" download>due dates and weights</a>`, `<a href="${esc(d.base_url)}" download>base instance (.txt)</a>`,
    `<a href="${esc(d.solution_url)}" download>schedule (start per operation)</a>`]
    : [`makespan ${num(d.makespan)}`, d.ref_failed ? `${d.ref}: no solution` : `${d.ref ? d.ref : "best known"} ${num(d.ub)}`, `lower bound ${num(d.lb)}`,
    d.gap == null ? "" : `gap ${(d.gap > 0 ? "+" : "") + d.gap.toFixed(2)} %`,
    `time to best ${secs(d.time_to_best, d.time_exact)}`, `run ${secs(d.run_seconds, true)}`, `${d.jobs} jobs × ${d.machines} machines`,
    `${num(d.operations)} operations`, d.options ? `${num(d.options)} machine options` : "", `${num(crit)} critical`,
    `<a href="${esc(d.instance_url || `instances/${encodeURIComponent(d.instance)}.txt`)}" download>instance (${F ? ".fjs" : ".txt"})</a>`,
    d.setup_url ? `<a href="${esc(d.setup_url)}" download>setup times (one point per job)</a>` : "",
    `<a href="${esc(d.solution_url || `solutions/${encodeURIComponent(d.instance)}.json`)}" download>schedule (${F ? "machine and start per operation" : "ScheduleOpt format"})</a>`])
    .filter(Boolean).map(x => `<span>${x.startsWith("<a") ? x : esc(x)}</span>`).join("");
  const G = { job: null, bars: [] };
  const cv = document.getElementById("gc"), box = document.getElementById("gbox"), tip = document.getElementById("tip");
  const draw = () => {
    const css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
    const left = 46, right = 12, top = 24, rowH = Math.max(5, Math.min(26, Math.floor(620 / d.machines)));
    const W = Math.max(640, box.clientWidth - 2), H = top + rowH * d.machines + 8, dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = (W - left - right) / d.makespan, x = t => left + t * sx;
    ctx.fillStyle = col("--surface"); ctx.fillRect(0, 0, W, H);
    ctx.font = "11px " + col("--mono"); ctx.textBaseline = "middle";
    const raw = d.makespan / 10, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(f => f * mag).find(v => v >= raw);
    ctx.strokeStyle = col("--line"); ctx.fillStyle = col("--muted"); ctx.lineWidth = 1;
    for (let t = 0; t <= d.makespan; t += step) {
      ctx.beginPath(); ctx.moveTo(Math.round(x(t)) + .5, top - 4); ctx.lineTo(Math.round(x(t)) + .5, H - 8); ctx.stroke();
      ctx.textAlign = "center"; ctx.fillText(t.toLocaleString("en-US"), x(t), 11);
    }
    ctx.textAlign = "right";
    for (let m = 0, every = Math.ceil(12 / rowH); m < d.machines; m += every) ctx.fillText("M" + (m + (ONE ? 1 : 0)), left - 6, top + m * rowH + rowH / 2);
    G.bars = [];
    const pad = rowH > 10 ? 2 : rowH > 6 ? 1 : 0;
    for (const o of d.ops) {
      const [j, k, m, s, du, c] = o;
      const bx = x(s), bw = Math.max(1, du * sx), by = top + m * rowH + pad, bh = rowH - 2 * pad;
      const sel = G.job === j, dim = G.job != null && !sel;
      ctx.globalAlpha = dim ? 0.22 : 1;
      ctx.fillStyle = col(sel ? "--g-job" : c ? "--g-crit" : "--g-op");
      ctx.fillRect(bx, by, Math.max(1, bw - (bw > 3 ? 1 : 0)), bh);
      ctx.globalAlpha = 1;
      G.bars.push([bx, by, bw, bh, o]);
    }
    ctx.strokeStyle = col("--bad"); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x(d.makespan), top - 4); ctx.lineTo(x(d.makespan), H - 8); ctx.stroke();
  };
  const at = e => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    for (let i = G.bars.length - 1; i >= 0; i--) { const [bx, by, bw, bh, o] = G.bars[i];
      if (px >= bx && px <= bx + Math.max(bw, 2) && py >= by && py <= by + bh) return o; }
    return null;
  };
  cv.addEventListener("mousemove", e => {
    const o = at(e); if (!o) { tip.hidden = true; return; }
    const [j, k, m, s, du, c] = o;
    const jobLine = !(DUE || SWC) ? "" : (SWC ? `\nfamily ${d.family[j]}, released ${d.release[j]}` : "")
      + `\njob ends ${d.ends[j]}, due ${d.due[j]}, weight ${d.weights[j]}`
      + (d.ends[j] > d.due[j] ? `\nlate by ${d.ends[j] - d.due[j]}` : "\non time");
    tip.textContent = `job ${j}, operation ${k}\nmachine ${m + (ONE ? 1 : 0)}\n${s} – ${s + du} (duration ${du})`
      + (DUE || SWC ? jobLine : c ? "\ncritical" : "");
    tip.hidden = false; tip.style.left = (e.clientX + 14) + "px"; tip.style.top = (e.clientY + 12) + "px";
  });
  cv.addEventListener("mouseleave", () => { tip.hidden = true; });
  cv.addEventListener("click", e => { const o = at(e); G.job = o && G.job !== o[0] ? o[0] : null; draw(); });
  window.addEventListener("resize", draw);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
  draw();
}
