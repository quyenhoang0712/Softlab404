# Dataset card: PIP's feelings

4640 made-up visits to PIP's room with how PIP feels at one to four moments of each. The format is in [SPEC.md](SPEC.md).

| File | What it holds |
| --- | --- |
| `data/scenarios.jsonl` | 4000 visits of 28 kinds (`generate.py --n 4000 --seed 7`) |
| `data/focus.jsonl` | 800 visits of 6 kinds about moments the first networks got wrong (`focus.py`); 640 are labelled |
| `data/labels.gemini.jsonl` | labels of 4640 visits by Gemini (`gemini-helium-low`) |
| `data/labels.claude.jsonl` | labels of 400 of the same visits by Claude (`claude-sonnet-5-5-medium`) |

**Who labelled.** Language models, not people. `annotate.py` tells each visit as a story and asks for the feelings by the
rules of [RUBRIC.md](RUBRIC.md); answers that break the format are asked for again. Where both labelled a visit, the
network learns their mean.

**How far they agree.** On 94 moments of the test split both labelled, the two name the same top feeling 77% of the time
(87% with near-ties allowed); the mean Jensen-Shannon divergence is 0.043 bits. They differ most on shyness.

**Splits.** 80/10/10 within each kind, by a hash of the visit's id. A visit is in one split only, but its kind is in all
three; the leave-4-families-out line of the [model card](MODEL_CARD.md) shows what that hides.

**Privacy.** No visitor's data is in here. Nothing was collected from the site.

**Known leanings.** Happy is the top feeling in 44% of the test moments and shy in under 3%. The robot forgives, fades and
tires as the guide says; another author would have given it another character.
