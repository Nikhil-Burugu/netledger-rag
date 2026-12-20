# Evaluating retrieval

The [expanded catalog](../data/demos.json) defines expected evidence by type and
name or change ticket. The evaluator resolves it against the current publication.
A missing or ambiguous label stops evaluation. The questions and grading labels
are excluded from indexing. Reports contain ranked IDs and missing records.

| Run | Graph | Vector | Combined | Complete answer contexts |
|---|---:|---:|---:|---:|
| [Local](../reports/expanded-local.json) | 80.83% | 45.83% | 98.33% | 20/20 |
| [Hosted](../reports/expanded-cloud.json) | 80.83% | 69.17% | 98.33% | 20/20 |

Each percentage is mean recall at five on 20 positive cases. The additional
unknown-address check passed in both profiles. For the South branch HTTPS
question two of three labeled records fit in the combined first five. The
destination appears later in the explicit path and reaches the full context.
This explains how the two summary measures can differ.

The equal combined scores mainly reflect tasks solved by direct tools. The
small, hand-labeled set favors known workflows. IDs and rankings can change as
history grows. These results measure coverage of expected records, with no
penalty for irrelevant extras. They do not establish diagnosis accuracy,
latency under load or generalization to unfamiliar networks.

The [original ten-question comparison](WEEK2-REPORT.md) uses a separate
25-node fixture. Reproduce it with `.\workbench.ps1 seed` followed by
`.\workbench.ps1 evaluate-baseline`. Add -Cloud to both for hosted replay.
Seed has its own namespace and is independent of synchronization.
