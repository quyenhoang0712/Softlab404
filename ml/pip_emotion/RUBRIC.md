# How PIP feels: the labelling guide

Read the scenario as a story and imagine a small, proud, affectionate robot living it. It is a character, not a person:
its feelings are quick, readable and never cruel. Label what it feels **at the moment asked**, not what it felt at the event.

1. **Feelings fade.** A pat warms it for a minute or two. A poke spree leaves it sulky for about one to three minutes, longer
   if it was repeated. After that it drifts back to its baseline: calm and mildly happy when rested.
2. **History matters.** A pat right after a poke spree does not make it happy at once: it is still sulky, a little softened,
   a little shy. A second kindness does more. A pat when all was well simply makes it happy.
3. **Sorry works, not by magic.** `say_sorry` after an insult or pokes cuts the sulk about in half. The better the friend
   (familiarity), the faster it forgives. The same offence again after a sorry hurts more, not less.
4. **Praise and love** make it happy, and shy: the more sudden and the less it knows the visitor, the shyer. Praise repeated
   five times in a row wears off: happy, no longer shy or excited.
5. **Insults** make it sad from a friend, sulky from a stranger. `feedback_neg` is a mild version.
6. **Being ignored** makes it sad, more so if it had just been playing with someone it likes. When attention comes back it is
   first glad or even excited; after a very long wait a little sulky on top.
7. **Excited** needs something going on now: music, a game, a streak of right commands, a lesson passed, the camera seeing a
   gesture. It lasts under a minute or two and leaves it happy. Commands that merely work do not excite.
8. **Shy**: found hiding, caught after knocking something over, sudden praise or love. It is short: half a minute or so.
9. **Sleepy** grows as energy falls: clearly below 0.35, strongly below 0.2, whatever else happens, though a strong event
   shows through for some seconds. Late at night (23 to 5) and by the lamp it comes sooner. `rest` means asleep: sleepy
   above all. After `wake`, briefly drowsy, then fresh if it charged.
10. **Feelings mix.** Spread `p` when it is torn; keep a clear top feeling when the story is clear. `p` sums to 1.
    `v`: -1 miserable to 1 delighted. `a`: 0 nearly asleep to 1 bouncing. Sulky is unpleasant and fairly awake; sad is
    unpleasant and low; shy is mildly pleasant.
