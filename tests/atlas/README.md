# Joins between the data files

`test_joins.py` checks 97 joins and uniqueness rules across `data/`, the research marks and the release asset: each has a ceiling of
broken rows and a floor of rows tested, held in `floors.json`. Python 3 standard library only, and it changes nothing. It came from the
estate audit of 30 November 2026.

```bash
python3 tests/atlas/test_joins.py . --asset data/fs-volumes-world.json.gz
```

Exit 0: all pass. 1: a check failed or has no floor. 2: some were skipped (nine need the asset), and a skipped check has not passed.
`--strict` asks for no broken rows anywhere, which lists the known defects.

**The floors are a ratchet.** A ceiling above 0 is a defect measured on 30 November 2026 (commit `9d6f425`). Lower it when the defect
shrinks. Never raise one. Write the file again (`--write-floors`) only from a state somebody has reviewed.

**In the build it reports and does not yet block** (`.github/workflows/deploy-r2.yml`, job `prep`): the result is in the run's summary, with a
warning when something fails. To make it a gate, remove `continue-on-error` and the final `exit 0` from that step.
