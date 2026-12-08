
Run: 2026-12-08T13:02:51.749Z

## Study Material Retrieval agent (SciQ)

Dataset: SciQ (Welbl, Liu and Gardner, 2017), 13,679 science questions, official split 11,679 train / 1,000 validation / 1,000 test (85 / 7.5 / 7.5). Nothing is trained: the train split's support paragraphs act as distractor passages in the index, validation is used to choose settings, and test gives the final figures. Questions with no support paragraph are skipped.

Corpus: 12,241 unique support paragraphs, cleaned and split into 13,293 chunks (1,200 characters, 200 overlap) by the app's indexMaterial(), indexed in 1 s. Query = the question text, sent to the app's retrievePassages() (Postgres full-text search, English stemming and stop words). Hit@k = the question's gold paragraph is in the top k. The app sends the top 6 to the Teaching and Assessment agents.

| Split | Queries | Hit@1 | Hit@3 | Hit@5 | Hit@6 | Hit@10 | MRR@10 | No result | Median latency | p95 latency |
|---|---|---|---|---|---|---|---|---|---|---|
| Validation | 887 | 56.5% | 76.4% | 83.1% | 84.8% | 89.1% | 0.678 | 0 | 752 ms | 903 ms |
| Test | 884 | 55.5% | 76.8% | 83.4% | 84.7% | 90.2% | 0.674 | 0 | 753 ms | 904 ms |
