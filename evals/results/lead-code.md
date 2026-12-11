### Lead intake (coded version)

| Metric | Result |
| --- | --- |
| Label accuracy (hot / warm / cold / spam) | 97.5% |
| Score band accuracy | 97.5% |
| Field match (email, company, budget) | 100.0% |
| Items that should be reviewed and were | 88.9% |
| Share of all leads sent to review | 30.0% |
| Failed runs | 0 of 40 |
| Average time per lead | 4.6 s |
| Average AI cost per lead | $0.00058 |

Model: `anthropic/claude-haiku-5.5`. 40 labeled leads. Run 2026-12-11.

#### Misclassified

| Item | Expected | Got |
| --- | --- | --- |
| lead-08 | hot | warm |
