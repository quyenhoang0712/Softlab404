# PIP's emotion model: specification

PIP is a small desk robot in a 3D room. Its feelings come from a small recurrent network that runs in the visitor's
browser, not from rules. This file is the contract between the dataset, the training code and the browser code.

## Emotions
`E = [happy, sad, sulky, excited, shy, sleepy]`, in this order everywhere.
The model answers with a distribution over `E` (feelings mix), valence `v` in [-1, 1] and arousal `a` in [0, 1].

## A scenario (one line of JSONL)
```json
{"id": "s000001", "family": "grudge", "start": {"energy": 0.8, "familiarity": 0.3, "hour": 21.5},
 "steps": [{"t": 0, "e": "room_enter"}, {"t": 12.5, "e": "poke_spam"}], "ask": [20, 60, 180]}
```
- `t`: seconds since the start, increasing. Lengths run from a few seconds to 30 minutes.
- `energy`: the battery at `t = 0`. It falls 0.5% a minute standing still, 3% a minute in play, and rises 10% a minute
  after `rest` until `wake`. `energy_at(t)` must be one shared function.
- `familiarity`: 0 a stranger, 1 an old friend. `hour`: local time of day, 0 to 24.
- `ask`: the moments PIP's feelings are wanted, each after at least one step (1 to 4 of them).

## Event vocabulary `K` (in this order)
click, head_pat, hover, poke_spam, command_ok, command_err, lesson_pass, feedback_pos, feedback_neg,
suggestion_accept, suggestion_dismiss, room_enter, room_exit, workspace_open, workspace_close, camera_start,
camera_stop, gesture_ok, lighting_night, lighting_day, mischief_knock, mischief_zap, mischief_righted, found_hiding,
prop_play, prop_lamp, music_play, ignored, pip_command, hide_seek, rest, wake, say_greeting, say_how_are_you,
say_thanks, say_praise, say_insult, say_love, say_goodbye, say_sorry, say_laugh

(`poke_spam`: poked many times in a row. `mischief_knock`: PIP itself knocked something over. `mischief_righted`: the
visitor stood it back up. `mischief_zap`: PIP got a shock from the oscilloscope. `found_hiding`: the visitor found PIP
hiding. `prop_play`: PIP rides the record or the toy car. `prop_lamp`: PIP sits by the warm lamp. `ignored`: about two
minutes with no attention at all. `say_*`: what the visitor typed to PIP.)

## Labels
```json
{"id": "s000001", "at": [{"t": 20, "p": [0.02, 0.1, 0.8, 0.02, 0.03, 0.03], "v": -0.6, "a": 0.6}]}
```

## Model input, one vector per step
One-hot of the event (41 kinds + `query`), `log1p(seconds since the step before) / 8`, `log1p(seconds since the start) / 8`,
energy, asleep (0/1), familiarity, `sin` and `cos` of the hour (2π·hour/24).
Both times are capped at 1800 s, the longest the network has seen: a visitor may stay for hours.
**A question is a peek:** the network's memory after the last event is run through one `query` step with the time passed
since, and that result is thrown away. Only events change the memory. So the answer does not depend on how often it is asked.

**Memory fades:** before every step and every peek, each memory cell is multiplied by `exp(-seconds since the last event / τ)`.
Every cell learns its own τ, between 15 s and 600 s. So no feeling can outlive its cause for long, whatever the weights.

## Budget
At most 120 kB of JSON for the weights; a peek under 0.2 ms on a laptop; no runtime dependency.
