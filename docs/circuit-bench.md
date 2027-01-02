# The circuit bench: wiring the robot's brain

Clicking **PCB & Breadboard** (`pcb-bench`) on the lab bench opens a game: the visitor wires the brain of their robot on a
breadboard, switches the power on, and finds out why it does not work. It has to feel like bringing up a real robot.

Claude designs and reviews; Antigravity writes the code. Three tasks, one at a time: A, the circuit; B, the bench; C, the room.

## What makes it real

1. **The circuit is solved, never compared with an answer.** Any wiring that works electrically passes. Any other fails the
   way it would on a bench.
2. **Symptoms, not verdicts.** The bench says what an engineer would see ("the supply drops to 0.8 V and its CC lamp is
   on", "the LED is dark, 0.0 mA"). It never says "wrong hole".
3. **Hands off while it is live.** Parts and wires move only with the power off. Switching on is a decision.
4. **The meter is how you find out.** Two probes read volts between any two points, power on; continuity, power off.
5. **Parts die.** A burnt LED stays burnt until it is swapped for a new one (one click, no penalty but the mark on it).

## The bench

- **Supply**: 5.0 V, current limit 0.80 A (the one that stands on the 3D bench shows just that). Over the limit it goes from
  CV to CC: its voltage falls until the current is 0.80 A. Terminals `psu.+`, `psu.-`. Leads: 1.0 ohm in all.
- **Controller** (MCU board): runs from 5 V, its logic is **3.3 V**. Terminals `mcu.5V`, `mcu.3V3` (out, up to 0.3 A),
  `mcu.GND1`, `mcu.GND2`, `mcu.D2` … `mcu.D9`. Draws 80 mA. Starts at 4.5 V; resets (brownout) below 4.35 V.
  An output is 3.3 V behind 25 ohm; over 12 mA is out of spec (a warning), over 40 mA kills the pin. An input is 10 Mohm;
  over 3.6 V kills it.
- **Breadboard**: 30 columns, rows `a`-`e` and `f`-`j`; a column's five holes are one node, the channel between `e` and `f`
  separates them. Two rails at the top (`t+`, `t-`) and two at the bottom (`b+`, `b-`), each one node along its length, and
  **not** joined top to bottom. Hole ids: `a1` … `j30`, `t+1` … `b-30`. One lead to a hole; one wire to a terminal.
- **Parts on the board**: resistors 220 ohm, 1 kohm, 2 kohm (any two holes up to 10 columns apart); red LED (anode and
  cathode; 2.0 V and 10 ohm when it conducts, dark under 1 mA, burns over 30 mA, does not conduct backwards); capacitor
  470 uF (polarised: backwards at over 1 V it vents and is a short); motor driver, 6 pins across the channel: `IN1`, `IN2`,
  `GND` in row `e`, `OUT1`, `OUT2`, `VM` in row `f`, three columns wide.
- **Off the board, on leads**: motor (`M1`, `M2`; 33 ohm), arm servo (`SIG`, `5V`, `GND`; 200 mA at work, a 0.65 A surge as
  it starts), distance sensor (`VCC`, `TRIG`, `ECHO`, `GND`; 15 mA; its echo is a **5 V** output behind 470 ohm).
- The driver passes VM to an output whose input is over 2.0 V and ties it to GND otherwise, through 0.4 ohm. It needs VM of
  4.0 V and its GND on the common ground. The servo and the sensor need 4.5 V and a signal over 2.0 V against **their own**
  ground.

## The five circuits

The controller runs the test program of the circuit in hand; its pin map is printed on the card. Each builds on the last, on
the same board: what is there stays there.

| id | For | Passes when | The lesson, and what goes wrong |
|---|---|---|---|
| `power` | the heart | the controller runs off the rails, top and bottom rails both at 5 V (within 0.3 V) | rails are not joined; + to - is a short |
| `eyes` | the head | D2 high: the LED carries 2 to 20 mA; D2 low: it is dark | no resistor: the LED burns or the pin dies; backwards: dark |
| `wheels` | the wheels | D3 high, D4 low: the motor turns forwards; the other way round: backwards; no pin over 12 mA | a motor straight on a pin kills it; without a common ground the driver does nothing |
| `arms` | the arms | D5 drives the servo and the controller does not reset as it starts | without the capacitor across the rails the surge pulls the supply down: brownout, and the robot starts over and over |
| `sense` | the body | D6 triggers, D7 reads an echo of 2.0 to 3.6 V | 5 V into a 3.3 V pin kills it: a divider of 1 k over 2 k |

The surge: while the servo starts, the supply's leads carry the surge as well, so the rail sags by that current times 1 ohm.
With 100 uF or more, the right way round, between the nodes that feed the servo, the capacitor carries it and there is no sag.

Hints, three to a circuit, one at a time and only when asked for: first where to look, then what to measure, then what to do.

## Task A: the circuit (`frontend/src/shared/circuit/`)

Pure TypeScript: no React, no three.js, no DOM, no imports from outside the folder except types from `../i18n`.

- `board.ts`: points (holes and terminals), which of them are one node on the bare board, part kinds and their legs.
  `legsOf(kind, at, turned)` gives the holes a part's legs go into, or null if it does not fit.
- `bench.ts`: the state and the moves, all pure: `{ parts: Placed[], wires: Wire[], dead: DeadThing[] }`.
  `place`, `remove`, `connect(from, to, colour?)`, `replaceDead`. A move that is not possible returns the same state object
  and a reason (`'taken' | 'does-not-fit' | 'same-point'`), so the UI can say why. A `readBench(saved: unknown)` that takes
  anything and never throws: what cannot be read is left out.
- `solve.ts`: union-find over wires and the board's own nodes, then DC modified nodal analysis with a small dense solver.
  LEDs, the driver, the controller's state and the supply's limit are piecewise linear: iterate until no state changes, at
  most 60 rounds, and then report the last round (never loop for ever). Floating nodes get 1 Gohm to the supply's minus, so
  the matrix is never singular. Result: volts at every point, amps through every part and pin, supply volts, amps and mode.
- `run.ts`: `powerOn(bench, circuitId)` runs the circuit's test program step by step (each step: pin levels, then solve, then
  the surge if the servo starts) and returns `{ steps, died, symptoms, passed }`. `symptoms` are ids with numbers, such as
  `{ id: 'supply-cc', volts: 0.8, amps: 0.8 }`, not sentences. Also `probeVolts(solution, a, b)` and `continuity(bench, a, b)`.
- `circuits.ts`: the five: id, slot of the robot it is for, pin map, program, what it checks, and all words in `vi` and `en`
  (name, goal, lesson, three hints, a sentence per symptom). Vietnamese as spoken by a friendly lab mate, with accents,
  technical words kept as engineers say them (breadboard, servo, GND).

Tests, `frontend/tests/circuit.test.mjs`, in the style of `tests/robot-build.test.mjs` (esbuild bundle, node:test):
one good wiring of every circuit passes, on top of the ones before it; a **different** good wiring of each passes too; every
mistake in the table fails with its symptom and kills what it should kill; a short goes to CC at 0.80 A; a divider and an LED
with a resistor come out within 1 % of the values worked out by hand in a comment; a hundred random benches (seeded) never
throw, never give NaN, and solve in under 20 ms each; a broken saved bench is read for what it is.

## Task B: the bench (`frontend/src/room3d/lab/circuit/`)

Clicking `pcb-bench` opens `CircuitView`, as `keyboard` opens `TypingView`. Desktop only: it has to fit 1280 x 720 without
scrolling, and use the room on 1920 x 1080. It should look like a bench seen from above, not like a form: a dark mat, a
cream breadboard, silver and black instruments, real colours on wires and resistor bands. No cards within cards, no glow for
its own sake: what shines is a lamp that is on.

**Where things are.** One SVG (`viewBox` 0 0 1200 640). The breadboard in the middle, 30 columns 20 units apart, rails red
and blue along it, `a`-`j` and every fifth column printed. Left: the supply above, the controller below, its pins towards the
board. Right: the motor, the servo and the sensor. Every terminal has its printed name (`5V`, `GND`, `D2`, `TRIG`), never an id
such as `mcu.D2`. Beside the SVG, a narrow column: the five circuits with their marks, the card of the one in hand (goal, pin
map, hints on request). Under it, one row: the parts tray, wire colours, the meter, the main switch. Then the bench log.

**Hands** (power off only)

- Nothing in hand: press a free point and press another, or drag from one to the other, and there is a wire, in the chosen
  colour. Press a part or a wire to select it; Delete, or the button that appears, takes it off.
- Two-lead part in hand: press the hole for the first lead, then the one for the second. An LED and the capacitor say which
  lead it is ("long leg, +"). A resistor shows its colour bands and its value. Holes too far away for the second lead dim.
- The motor driver in hand: its ghost follows the pointer over row `e`, R turns it round, a press puts it in.
- Esc puts down what is in hand; with nothing in hand it closes the view. Ctrl/Cmd+Z undoes, Shift with it redoes.
- Pointing at a hole lights up the five holes it is joined to inside (a whole rail for a rail). This is what a breadboard
  is, and the one thing a beginner cannot see.
- A move that is not possible says why in one short line, and changes nothing.

**Power**. The main switch runs `powerOn` for the circuit in hand and plays its steps, 800 ms each. The supply shows volts, amps
and a CV or CC lamp; the controller's lamp is on while it runs, and blinks over and over on a brownout; LEDs shine by their
current; the motor turns the way its current goes; the servo's arm swings; a dying part gives one puff of smoke and stays
charred. Then the last step is held, and the steps are buttons: hold any of them and measure. What died is put into the bench
at once (`markDead`), and the held steps are a second run with it dead, so the meter never reads a part that is gone. While
it is on, parts do not move: trying to says "switch the power off first".

**Meter**. Two probes, red and black, each put on a point by choosing it and pressing the point. Power on: volts, two decimals,
of the held step. Power off: continuity, a beep mark and `0.0 ohm`, or `OL`. Floating probes read 0.00 V.

**Log**. The symptoms of the last run, as `describeSymptom` words them, pin trouble and deaths first. Passed: the lesson, and
a button to the next circuit. A dead part or pin has one button to swap it. Nothing tells the player which wire to move.

**Keyboard**. The SVG is one tab stop with a cursor on a point. Arrows move it to the next point that way, Enter does what a
press does, and a polite live region names the point and what sits in it. Everything else is an ordinary button.

**Files**

- `layout.ts`, pure: `pointAt(point): { x, y }`, `nearestPoint(x, y, within)`, `stepFrom(point, direction)`, `wirePath(from, to)`.
- `benchGame.ts`, pure: the whole game as `start(saved)` and `play(state, action)`: tool in hand, first lead, selection, undo and
  redo, power, held step, probes, the last run, a message id. React only draws it and sends actions.
- `benchStore.ts`: `{ version: 1, bench, passed, at }` in `localStorage['softlab.circuit']`, as `shared/robot/robotStore.ts` does
  it (never throws, follows other tabs, leaves a later version alone). The bench is kept between visits. Circuits open one
  after the other; a passed one can always be opened again.
- `CircuitView.tsx`, `Breadboard.tsx`, `Devices.tsx`, `Meter.tsx`, `circuit.css`, `words.ts` (both languages).
- In `shared/circuit/circuits.ts`, the words use printed names instead of ids such as `mcu.5V` or `sensor.VCC`.

`prefers-reduced-motion`: nothing turns, swings or puffs; arrows and words show it instead. Meaning is never in colour alone.

Tests, `frontend/tests/circuit-bench.test.mjs`: every point has its own place inside the viewBox, at least 16 units from any
other; arrows reach every point from `a1`; the whole of `power` and `eyes` is played through `play` alone, press by press, to a
pass; nothing moves with the power on; undo and redo give back the same bench; a burnt LED stays burnt through undo, save
and load, until it is swapped; the meter reads what `probeVolts` and `continuity` say; a broken save opens an empty bench.

## Task C: the room

What is wired is what the robot can do. The bench is where its brain is made; the robot on the lab bench is where it shows.

**The robot** (`scene/props/robotWorkshop.ts`). It is told which circuits are passed, `setWired(passed)`, from `benchStore.ts` by
way of `RoomScene`, as it is told its record. The end of the assembly stays as it is. After that, `hello()` (it is looked at)
plays one show, in this order, of what is wired, and nothing else moves:

- always: the small hop;
- `eyes`: two blinks;
- `wheels`: it rolls about 2 cm forwards and back to its place, its wheels or tracks turning with the way it goes, if the model
  has something that turns;
- `arms`: the wave, as today;
- `sense`: its head turns to one side, to the other, and back, and its chest lamp beats once at each side.

With nothing passed but the hop, its eyes stay at half their light. It ends exactly where it began, and under reduced motion
nothing moves. A circuit that is passed while the robot stands there counts at once.

**The way between them.** `RobotView`, where the robot stands: one line, "Brain wired: 2 of 5", and a button that goes to
`pcb-bench` ("Wire its brain", or "The circuit bench" when all five are done). `CircuitView`, once a circuit is passed and a
robot stands: a quiet button "See it on <name>" beside the next circuit, which goes to `my-robot`. No robot yet: nothing there.

**The 3D boards** (`roomMotion.ts`). Their lights no longer toggle with each click: they are on while the bench is open or once
`power` is passed, off otherwise (`setPcb(on)` in place of `togglePcb`), and the click has no reaction of its own any more.

**PIP.** `pcb-bench` is finished now: `howToData.ts` (what it is; steps: pick and wire with the power off, switch on and read the
log, measure with the two probes, hints, what it does for the robot), `roomGuide.ts` (its own line, and the lab bench's line),
`nudges.ts`, `popupRemarks.ts`, and `PopupPip` in the view as `TypingView` has it, where it covers nothing. Its voice: cheeky,
short, both languages, never a solution. Every list that says what opens, what is unfinished or what PIP speaks about has to
agree, and so do the tests that hold them together. `tooltip` and `description` in `interactions.ts` say what it is now.

Tests: the show moves only what is wired and ends in the same pose; `setPcb`; and the existing suites for PIP pass unchanged in
their rules (only data they list may change).

## Rules of this repository

- TypeScript strict, no `any`, no new dependencies. Two spaces, no semicolons, single quotes, trailing commas.
- Comments say why, in plain English, and only where the code cannot. Names are plain words.
- Never push, never commit: Claude reviews and commits.

## Task D: anyone can make the brain

The owner opened the bench and did not know how to begin, nor what it had to do with the robot's brain. So the same bench
gets a brain one can see growing, and a hand to hold. The physics, the free wiring and the meter stay as they are.

**The brain is there to see.** The side column begins with the robot's brain itself: a drawing of the board that goes into the
head, with five empty places on it. Each circuit is the test of one module, and a passed one drops its module into its place
with a click and a light. The heading is "Making the robot's brain", with "2 of 5 modules". When the fifth is in, the board fills the
view for a moment, its lamp comes on, "The brain is ready", and the one button leads to where it is fitted.

| Circuit | The module | In plain words |
|---|---|---|
| `power` | Power (the heart) | Bring electricity to the brain |
| `eyes` | Sight light | Let the brain switch the eyes on and off |
| `wheels` | Motor driver | Let the brain turn the wheels both ways |
| `arms` | Arm control | Let the brain move the arm without fainting |
| `sense` | Distance sense | Let the brain feel what is in front of it |

**Two ways to play.** "Show me how" (the default, for every circuit until it is passed) and "On my own" (what there is now). One
switch, remembered, changed at any time without losing a wire.

**Show me how.** One step at a time, in a bar right over the breadboard, not in the log:

- It says what to do and why in two short sentences, with no word nobody explained: "Drag a wire from the red + of the supply to
  the red line of the board. That line now carries electricity to every hole along it."
- Exactly the two points of the step pulse, with an arrow from one to the other; the part or wire colour to take is chosen
  already. Everything the step does not need is dimmed, and the parts tray shows only what this circuit uses.
- A step is done when the circuit is **electrically** as it should be, not when that very hole was used: whoever does it another
  way goes on just the same. What was done before is skipped.
- The last steps are to switch on and to look at what happens ("The red light is on: the brain runs").
- A wrong wire: the bar says which one and offers "Take it off". A dead part: what killed it, in one sentence, and "Swap it".

Steps are data, `guide.ts`, pure: `{ id, say, why, hand?, from?, to?, done(bench) }` per circuit, and `currentStep(bench, circuitId)`
finds the first one not done. Suggested points must be free on any board on which the earlier circuits were made; where a point
is taken, the next free hole of the same node is suggested.

**Plain words first.** Goals are the plain sentences of the table; numbers and pin names come under "Technical details", folded.
Each symptom says what it means after what was measured: "The LED is dark, 0.0 mA. No electricity gets through it: is it the
wrong way round?" In "On my own" it stays a question; only "Show me how" points at the place.

**The first time**, before anything else: three pictures, one sentence each, with "Skip". The board's five holes in a column are
one piece of metal (they light up); a wire carries electricity from one point to another; build with the power off, then switch on.

Tests: for all five circuits, one after the other on the same board, a player who does just what the guide says passes each; so
does one who starts from a board wired another way; no step is ever suggested on a taken point; the guide never says a step is
done on an empty board; each word exists in both languages and the steps hold no id such as `mcu.D2`.

**It is this robot's brain.** What stands at the right of the bench is not a motor and a servo but the visitor's own robot, drawn
from the parts they chose: its eyes, its wheels, its arm. Each has its cable to the board, and does at once what the circuit
makes it do. With no robot built yet, a plain one stands there.
