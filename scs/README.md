# schweminOPT Calendar Shop set (SCS, version 1, 2026)

Make-to-order shops with shift calendars: jobs visit a few work centres, an operation runs on one of several machines,
machines need a setup when the product family changes, and nothing happens at night or at the weekend unless the calendar
says so. Every job has a due date and a weight. 192 shops from 6 jobs on 4 machines to 4,000 jobs on 500 machines.

All times are whole minutes; time 0 is Monday 00:00.

## The groups

| Name | What it is |
|---|---|
| `scp_J_M_k` | one calendar for the whole plant: weekdays 06:00 - 22:00 |
| `scpb_J_M_k` | the same, with the most loaded work centre as a bottleneck on three shifts |
| `scpd_J_M_k` | `scp` with a downtime of 4 - 8 hours on half of the machines in the first two weeks |
| `scpx_J_M_k` | `scp` with one downtime on every machine: 4 - 8 hours, on a quarter of the machines 24 - 48 hours |
| `scpu_J_M_k` | `scp` with machines that run on unattended (not at all, for four hours, or without a limit) and operations that need somebody there |
| `scs_J_M_k` | every work centre on one, two or three shifts of its own, some with attendance on Saturday morning, half of the machines with a maintenance period, unattended running |
| `scpt_J_M_k` | small `scp` shops with tighter due dates, so that some lateness cannot be avoided |
| `scpk_B_s` | B proven `scpt` shops side by side, each on its own machines: the optimum is the sum of theirs |
| `scpz_J_M_k` | a plan was made first and every job is due when that plan finishes it: the optimum is 0 |

J = jobs, M = machines, k = number of the instance.

## The objective: weighted days late

A plant has one deadline a day, when it opens. The deadlines are, for every calendar day on which any machine starts a full
shift, the earliest such start; behind the last one they go on every 24 hours. A job due at `d` and finished at `e` is late by
the calendar days between the first deadline at or after `d` and the first one at or after `e` (0 if that is the same day). So
a job due at Friday's opening and finished on Friday evening is ready for Monday's opening: three days late. The objective is the sum
over the jobs of weight x days late.

## The rules of a schedule

- **Machine:** an operation runs on one of its `options`, a machine does one thing at a time, and it is taken from the start of
  the setup to the end of the run.
- **Job:** operations follow in order; a setup starts only when the job has arrived from its previous operation, any lag included.
- **Setup:** its length depends on the family before and after on that machine. It lies completely inside one full shift; with
  `setup_may_split` it may go on in the next one.
- **Run:** starts at a moment when somebody is there, goes on whenever the machine can run, and pauses otherwise. With
  `no_interrupt` it must fit without a pause.
- **When a machine can run:** in full shifts and attendance times, and unattended for up to `unattended` minutes after them.
- **External operations** (at a supplier) take no machine and start as early as they can.

## Format

One JSON file per shop. Shops with more than 600 jobs are packed with xz.

| Field | Content |
|---|---|
| `horizon` | the calendars are given up to this minute; after it every machine is in a full shift |
| `machines[m].centre` | the work centre of the machine |
| `machines[m].full` | full shifts `[start, end]`: setups and runs |
| `machines[m].attendance` | somebody is there, but no setups: runs start and go on |
| `machines[m].unavailable` | maintenance or breakdown: nothing goes on |
| `machines[m].unattended` | minutes a run goes on after the last attended moment (0: none, null: no limit) |
| `machines[m].setup` | the setup minutes `[from][to]` between families; the last row is for the first job on the machine |
| `clocks` | named windows for lags and external operations: `plant` (working hours), `days` (working days) |
| `centres` | the machines of every work centre |
| `jobs[j]` | `family`, `release` (earliest start), `due`, `weight` |
| `jobs[j].operations[i].options` | `[machine, minutes]` pairs |
| `jobs[j].operations[i]` flags | `no_interrupt`, `setup_may_split`, `unattended: false` (somebody must be there during the run) |
| `jobs[j].operations[i].external` | an operation at a supplier: its minutes, on the windows of `clock` (null: every minute counts) |
| `jobs[j].lags[i]` | between operation i and i + 1: a list of `[clock or null, minutes]`, one after the other |
| `reference_makespan` | the plan length the due dates were drawn from |
| `known_optimum` | the optimum, where it is known by construction |

A schedule file lists every operation with `job`, `index`, `machine`, `setup_start`, `setup_end`, `run_start` and `end`;
an external operation has `external`, `start` and `end`. Jobs, machines, operations and families are numbered from 0.

## How the shops were made

Drawn at random from fixed seeds:

- **Work centres:** about M / 3, in the order of the process; their number of machines follows their work. The machines of a
  centre differ in speed (factors 1.0 to 1.2). In centres of more than three machines a family is qualified for two or three.
- **Product families:** about J / 8 (3 to 20), of unequal popularity, each with a route through 2 to 8 centres and a base time
  per step (median 90 minutes). A job is an order of one family with a lot size (times x 0.4 to 3).
- **Setups:** seven centres in ten need one between different families: 10 minutes plus a distance between the families, at
  most 180.
- **Lags and suppliers:** a tenth of the steps are followed by 30 - 240 minutes of cooling or drying, a tenth by 15 - 60
  minutes of plant time; one job in ten has an operation at a supplier.
- **Release dates:** half of the jobs are there at the start, the others arrive over the first half of the plan.
- **Due dates:** the job's earliest possible end plus 0 to 30 % of the remaining length of a reference plan, tight on purpose.
  Weights 4 / 2 / 1 for 20 / 60 / 20 % of the jobs.

`scs_index.csv` lists the shops with their sizes and the optimum where it is known; `checksums.sha256` has the checksums.
