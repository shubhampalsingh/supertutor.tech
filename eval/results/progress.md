Run: 2026-12-08T13:25:40.115Z

## Progress and Revision agent: mastery decisions (simulation)

2,000 simulated learners with a hidden ability p between 0.2 and 1.0, split 1,000 validation (seed 1) and 1,000 test (seed 2). A learner has truly mastered the topic when p >= 0.75. Each takes four 5-question quizzes; after each quiz the app's updateMastery() rule and pass rule decide "mastered" or "revise". Positive class = mastered.

### Validation: choosing the mastery threshold (decision after quiz 2)

| Threshold | Accuracy | Precision | Recall | F1 | TP / FP / TN / FN |
|---|---|---|---|---|---|
| 0.6 | 79.2% | 59.8% | 93.3% | 72.9% | 280 / 188 / 512 / 20 |
| 0.65 | 83.9% | 67.7% | 88.7% | 76.8% | 266 / 127 / 573 / 34 |
| 0.7 | 86.5% | 75.7% | 81.0% | 78.3% | 243 / 78 / 622 / 57 |
| 0.75 | 86.4% | 82.3% | 69.7% | 75.5% | 209 / 45 / 655 / 91 |
| 0.8 | 86.9% | 88.2% | 65.0% | 74.9% | 195 / 26 / 674 / 105 |
| 0.85 | 82.9% | 89.6% | 48.7% | 63.1% | 146 / 17 / 683 / 154 |
| 0.9 | 79.4% | 94.3% | 33.3% | 49.3% | 100 / 6 / 694 / 200 |

Best F1 on validation: threshold 0.7. The app uses 0.75.

### Test set, app threshold 0.75, by number of quizzes taken

| After quiz | Accuracy | Precision | Recall | F1 | TP / FP / TN / FN |
|---|---|---|---|---|---|
| 1 | 81.8% | 84.2% | 53.3% | 65.3% | 171 / 32 / 647 / 150 |
| 2 | 85.3% | 86.3% | 64.5% | 73.8% | 207 / 33 / 646 / 114 |
| 3 | 85.8% | 78.1% | 77.6% | 77.8% | 249 / 70 / 609 / 72 |
| 4 | 88.6% | 80.9% | 84.4% | 82.6% | 271 / 64 / 615 / 50 |

### Test set, validation-chosen threshold 0.7

| After quiz | Accuracy | Precision | Recall | F1 | TP / FP / TN / FN |
|---|---|---|---|---|---|
| 1 | 81.8% | 84.2% | 53.3% | 65.3% | 171 / 32 / 647 / 150 |
| 2 | 86.5% | 80.2% | 76.9% | 78.5% | 247 / 61 / 618 / 74 |
| 3 | 86.0% | 74.3% | 86.3% | 79.8% | 277 / 96 / 583 / 44 |
| 4 | 87.7% | 75.5% | 91.3% | 82.7% | 293 / 95 / 584 / 28 |
