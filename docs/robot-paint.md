# The robot: shell, paint, and its brain last of all

What the visitor wants, in the order it happens: the robot is put together **without a brain**; it is **painted**, by hand,
with a spray gun, every part of it; it can be **taken apart** as the robot arm can, into some two dozen pieces; not a drop of
paint may land in the room; and **the brain goes in last**, when everything else is done. That is when it wakes.

Claude designs and reviews; Antigravity writes the code. Three tasks, one at a time.

## The whole of it

| Step | Where | What the visitor does |
|---|---|---|
| 1 Shell | the four drawers, the arm | picks head, body, wheels, arms; the arm fits them. It stands there dark: no light, no move |
| 2 Paint | the spray booth | takes it apart, tapes, sprays, dries, peels, puts it together |
| 3 The brain is made | the circuit bench | passes all five circuits: power, eyes, wheels, arms, sensor. May be done at any time |
| 4 The brain goes in | the lab bench, the arm | last of all. The robot wakes and does everything it was wired for, one after another |

## Why no paint gets into the room: the booth

Paint is only ever sprayed inside a **spray booth**, a view of its own with the robot on a turntable in it. It is built as
real ones are, and each thing that keeps the paint in is something to see or do:

- **Three walls, a floor of masking paper, a glass front.** What misses the robot lands on the paper behind it and stays
  there, in its colour. Nothing else can be hit: the gun's aim ends at the walls.
- **An interlock.** The trigger is dead until the glass is down and the fan runs. The fan draws the mist to a filter at the
  back, which slowly takes the colours of what was sprayed.
- **Masking tape** on eyes, chest lamp and the empty slot for the brain. It takes paint like everything else, and peels off at the
  end with clean edges: the best moment of it.
- **The paper is a picture.** The robot's outline stays bare where it stood in the way. The sheet can be kept: it hangs by
  the lab bench with the robot's name on it. Paint in the room, but only this way.

## How the paint behaves

- A cone from the nozzle: dense in the middle, thin at its edge, nothing on what faces away or lies behind another piece.
- Coats: thin is a speckle with metal showing through, two passes cover, too much in one place **runs**. Lamp on: it dries and
  turns from wet to satin. A run is taken off by sanding that piece back to metal.
- Colours: ten tins, and a wheel for a colour of one's own. Finish: satin, gloss, metallic.
- "Paint what is left" finishes a piece that is four fifths done, so nobody has to hunt for the last speck. Undo by stroke.

## What it looks like

Chosen by the owner from drawn models: a box on tracks or wheels that is plainly PIP's kin. Cut corners, a dark screen with two
upright eyes that have a nick in them, a small smile, short ears, an aerial with a square tip. The brain is a green card in a
slot on top of the head, and its edge shows. Any head goes on any body:

| Drawer | | | |
|---|---|---|---|
| Head | `goggles` twin eyes | `screen` PIP's own face | `dome` round, with headphones |
| Body | `crate` a box with a hatch | `suitcase` | `toolbox` two drawers and a lid |
| Wheels | `tracks` | `duo` two big wheels | `rover` six small ones |
| Arms | `claw` grippers | `mitten` fingers | `tripod` three thin fingers and a hose |

## Task A: no brain until the end

- `shared/robot/robotData.ts`: version 3, `robot.brain: boolean`. A new robot has none. Robots saved by versions 1 and 2 stood
  there awake: they keep their brain.
- The assembly (`ASSEMBLY_ORDER`, `assemblyPose`, `robotWorkshop.ts`, `workshop.ts`) ends with the head. The robot goes to its
  place on the bench and stands dark: eyes, chest and lamps at 0, no hop, no wave, the slot on its head empty.
- **Fitting the brain** is a job of the arm of its own, of the same making as one part's: the board comes down on the mat, the
  arm takes it, sets it into the slot, and the robot wakes as it did at the end of the old assembly (flicker, look round), then
  plays the whole show of `hello()` once: hop, blinks, roll, wave, look about. `startBrain()` beside `startAssembly()`;
  skipping and reduced motion as there.
- What the brain still waits for is one pure function, `brainWaitsFor(robot, passed)`, in `lab/robot/workshop.ts`: `'circuits'`
  until all five are passed, then `null`. Task C puts `'paint'` before it. `startBrain()` refuses while it waits for anything,
  while no robot stands, and when the robot has a brain.
- Clicked while it has no brain, it does nothing at all. `setWired` moves only a robot with a brain.
- `RobotView`, where it stands without a brain: naming comes first, as now; then one line that says where it is ("No brain
  yet. Its circuits: 2 of 5.") and one button: "Make its brain" to `pcb-bench`, or "Fit the brain" when nothing is missing. With
  a brain: the line about the circuits, as now.
- `CircuitView`: "See it on <name>" shows only for a robot with a brain. Without one: nothing after the first four circuits,
  and "Fit the brain in <name>", which goes to the robot, once all five are passed.
- PIP's words (`howToData`, `roomGuide`, `nudges`, `popupRemarks`) tell this order: shell, circuits, brain last. They do not
  speak of paint yet. Rules of the tests stay as they are.
- Tests: the new order, a dark robot stays dark and still, the brain's fitting ends in the same pose as a robot that is loaded
  awake, versions 1 and 2 are read with a brain, startBrain refuses in each wrong case. The browser test for the robot in
  `e2e/smoke.spec.ts` follows the new order ("The arm is fitting: wheels (1/4)").

## Task B: pieces, and taking it apart (built)

- `props/robotModels.ts` draws each part from some hundred named shapes (`Sketch.piece`). `props/robotPieces.ts` sorts them into
  **22 to 25 pieces** a robot, each with a name in both languages: a hundred were far too many to sort through. A small
  shape stays on the piece it is screwed to and still takes a colour of its own, because paint lands where the gun points.
- `robotInPieces(ids)` gives every piece where it belongs, and how far it goes when the robot is apart. The room keeps its merged
  meshes: `robotPartModel`. Both lay out their paint in the same way (`paint/charts.ts`), and a test holds them to it.

## Task C: the booth (built)

- `paint/sprayer.ts`: where paint goes. Numbers only, no scene: cone, shade, coats, runs, sanding, undo, filling in.
- `paint/coat.ts`: how it looks on the metal. `paint/picture.ts`: a layer as a small picture to keep.
- `paint/booth.ts`: the booth, a scene of its own on a canvas of its own, loaded when it is first opened. The room is paused meanwhile.
- `lab/robot/PaintView.tsx`: the panel. Keyboard: arrows aim, Space sprays, Q and E turn.
- `shared/robot/paintStore.ts` keeps one picture a part, for the robot that was built at that time. `robot.painted` is true once it
  is dry and the tape is off, or when the visitor keeps it as it is; `brainWaitsFor` says `'paint'` until then.
- Not built: the sheet of paper as a keepsake on the wall.

## Rules of this repository

- TypeScript strict, no `any`, no new dependencies. Two spaces, no semicolons, single quotes, trailing commas.
- Comments say why, in plain English, and only where the code cannot. Names are plain words. No em dashes in visible text.
- Never push, never commit: Claude reviews and commits.
