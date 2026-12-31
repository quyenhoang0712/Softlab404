# Model card: PIP's feelings (`gru-1layer-peek-fade`)

## What it is

A small recurrent network that decides how PIP, the desk robot in the 3D room, feels. It reads what happened during the
visit (41 kinds of event: a pat, a poke spree, an insult, a sorry, being ignored…), when it happened, PIP's battery, the
hour and how well it knows the visitor. It answers with a mix of six feelings (happy, sad, sulky, excited, shy, sleepy),
how pleasant that is (−1 to 1) and how awake (0 to 1). PIP's face, posture, walk, voice and lines follow the answer.

- One GRU layer of 32 cells with fading memory, one linear head; int8 weights, 16 kB of JSON.
- Runs in the visitor's browser (`frontend/src/pip/feelings/feelingsModel.ts`). Nothing is sent anywhere, nothing is learned
  from visitors: the weights are fixed.
- Input, memory and labels are specified in [SPEC.md](SPEC.md); the data in [DATASET_CARD.md](DATASET_CARD.md).

It does not recognise the visitor's emotions, and it is no model of human feelings. It makes a cartoon robot believable.

## Training

3720 labelled visits train five larger networks (64 cells). Their mean answer labels 8000 fresh visits, and the 32-cell
network learns from both. The best of three seeds is chosen on the validation split; the test split is seen by neither
the teachers nor the student. `./retrain.sh` repeats it: about 16 minutes on a MacBook M1, CPU only.

## Results

### Hand-written exams

Short stories with the feelings that would be right, those that would be wrong and whether it feels good or bad. All
three must fit. They were written by one author (Claude), who also wrote the labelling guide; no visit occurs in the data.

| | If/else rules before | This network |
| --- | ---: | ---: |
| Exam 1 (60 stories), graded often during development | 39 (65%) | 59 (98%) |
| Exam 2 (40 harder stories), graded once, after the network was final | 28 (70%) | 39 (97.5%) |

The rules give no pleasantness, so they were spared that part. The one miss in exam 2: laughed at just after an electric
shock, PIP is happier than it should be. `frontend/tests/pip-feelings-exam.test.mjs` keeps both exams passing.

### Held-out labels (460 visits, 1236 moments)

| | Same top feeling | Top, near-ties allowed | KL | Pleasantness, mean error |
| --- | ---: | ---: | ---: | ---: |
| Always happy | 44.0% | 52.4% | 7.97 | 0.353 |
| Last event only (logistic regression) | 62.1% | 71.3% | 0.192 | 0.178 |
| **This network, int8** | **86.0%** | **94.3%** | **0.034** | **0.070** |
| Kinds of visit it never trained on (4 of 34 left out) | 83.8% | 92.6% | 0.036 | 0.072 |
| Two labellers with each other | 76.6% | 87.2% | 0.207 | 0.102 |

The network agrees with the labels more than two labellers agree with each other because most labels come from one of
them: it learned that labeller's taste, not a truth beyond it.

## Limits

- **No person labelled anything.** The feelings are what two language models thought right after reading
  [RUBRIC.md](RUBRIC.md). Whether visitors find PIP believable has not been measured.
- **Shyness is the weakest**: found in half of the moments the labels call shy (32 in the test split). It is short and lies
  close to happy and excited; PIP then shows a mix of them.
- **The visits are made up** by `generate.py` and `focus.py`. Real ones will be messier.
- Its numbers are the strength of a feeling in a mix, not the probability of being right.
- A forgiven PIP is not fully forgiven: one sorry takes about a third off a sulk, as the labels have it. The rest fades
  within minutes.
