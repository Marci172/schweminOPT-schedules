# schweminOPT Work Centre set (SWC, version 1, 2026)

Fifteen flexible job shop instances in the shape of a mid-size make-to-order shop, `swc_J_M_k` with J jobs and M
machines: 100 x 20, 200 x 30, 300 x 40, 500 x 60 and 1000 x 100, three instances each (451 to 6,775 operations).

Benchmark sets from the literature let every job visit every machine. In a shop a job visits a few work centres,
can run on any of a centre's similar machines, and a machine needs a changeover when the product changes. This set
has that shape:

- **Work centres.** About M / 3 groups of similar machines, in the order of the process. A centre has machines in
  proportion to its share of the work; the machines of a centre differ in speed (factors 1.0 to 1.2).
- **Product families.** About J / 20 families (6 to 40) of unequal popularity. A family has a route through 3 to
  10 centres in process order (a quarter of the routes return once to an earlier centre) and a base time per step.
- **Jobs.** A job is an order of one family with a lot size (times x 0.4 to 3); one job in ten skips a step. An
  operation runs on any machine of its centre, in centres of more than three machines on the two or three machines
  its family is qualified for. On average 1.9 to 2.7 machines per operation, 4.5 to 7.7 operations per job.
- **Setup times.** In six centres of ten a machine needs a changeover between two jobs of different families that
  follow each other on it: a base time plus a distance between the two families (the triangle inequality holds).
  There is none between jobs of one family, and none before a machine's first operation.
- **Release dates.** Four jobs in ten are in the shop at time 0; the others arrive during the first half of the
  horizon H (the work of the most loaded centre per machine).
- **Due dates and weights.** Due date = release date + the job's work + 0.1 to 1.0 x 0.6 x H; weights 4 / 2 / 1 for
  20 / 60 / 20 % of the jobs.

## Format

One JSON file per instance:

| Field | Content |
|---|---|
| `jobs` | `jobs[j][k]` = the options of operation k of job j, each `[machine, duration]` (machines from 0) |
| `family` | the product family of every job |
| `release`, `due`, `weights` | per job |
| `centres` | `centres[c]` = the machines of work centre c |
| `setups` | `{centre: matrix}`: `matrix[a][b]` = the changeover on a machine of that centre between a job of family a and a directly following job of family b; centres not listed have none |

`swc_index.csv` lists the instances, `checksums.sha256` their SHA-256. `generate.py` writes the files from the
seeds (`--check` regenerates and compares); the files are the definition of the set.

## Objectives

The schedules on the website are for: the total weighted tardiness (sum of weight x max(0, end - due)); the weighted
number of late jobs; the maximum lateness (max of end - due); tardiness + 5 x the total setup time; late jobs first,
then tardiness (strict order); and the Pareto front of tardiness and total setup time. `validation/swc_check.py`
(standard library) checks a schedule and recomputes all of them.

Licence: CC BY-SA 4.0.
