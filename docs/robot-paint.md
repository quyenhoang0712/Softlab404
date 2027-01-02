# The robot: shell first, then a brain, then paint

What the visitor wants, in the order it happens: the robot is put together **without a brain**; its brain is made on the
circuit bench and only then fitted; once it is whole it is **painted**, by hand, with a spray gun, every part of it; it can
be **taken apart** as the robot arm can, into many small pieces; and not a drop of paint may land in the room.

Claude designs and reviews; Antigravity writes the code. Three tasks, one at a time.

## The whole of it

| Step | Where | What the visitor does |
|---|---|---|
| 1 Shell | the four drawers, the arm | picks head, body, wheels, arms; the arm fits them. It stands there dark: no light, no move |
| 2 Brain | the circuit bench | passes the first circuit (`power`): the board has power, so it is a brain. The arm fits it, the robot wakes |
| 3 Paint | the spray booth | tapes, sprays, dries, peels |
| 4 More | the circuit bench | the other four circuits wake its eyes, wheels, arms and sensor, as now |

## Why no paint gets into the room: the booth

Paint is only ever sprayed inside a **spray booth**, a view of its own with the robot on a turntable in it. It is built as
real ones are, and each thing that keeps the paint in is something to see or do:

- **Three walls, a floor of masking paper, a glass front.** What misses the robot lands on the paper behind it and stays
  there, in its colour. Nothing else can be hit: the gun's aim ends at the walls.
- **An interlock.** The trigger is dead until the glass is down and the fan runs. The fan draws the mist to a filter at the
  back, which slowly takes the colours of what was sprayed.
- **Masking tape** on eyes, chest lamp and the slot of the brain. It takes paint like everything else, and peels off at the
  end with clean edges: the best moment of it.
- **The paper is a picture.** The robot's outline stays bare where it stood in the way. The sheet can be kept: it hangs by
  the lab bench with the robot's name on it. Paint in the room, but only this way.

## How the paint behaves

- A cone from the nozzle: dense in the middle, thin at its edge, nothing on what faces away or lies behind another piece.
- Coats: thin is a speckle with metal showing through, two passes cover, too much in one place **runs**. Lamp on: it dries and
  turns from wet to satin. A run is taken off by sanding that piece back to metal.
- Colours: ten tins, and a wheel for a colour of one's own. Finish: satin, gloss, metallic.
- "Paint what is left" finishes a piece that is four fifths done, so nobody has to hunt for the last speck. Undo by stroke.

## Task A: no brain at first

- `shared/robot/robotData.ts`: version 3, `robot.brain: boolean`. A new robot has none. Robots saved by versions 1 and 2 stood
  there awake: they keep their brain.
- The assembly (`ASSEMBLY_ORDER`, `assemblyPose`, `robotWorkshop.ts`, `workshop.ts`) ends with the head. The robot rolls to its
  place pushed by the arm's last touch, and stands dark: eyes, chest and lamps at 0, no hop, no wave, the slot on its head empty.
- **Fitting the brain** is a job of the arm of its own, of the same making as one part's: the board comes down on the mat, the
  arm takes it, sets it into the slot, and the robot wakes as it did at the end of the old assembly (flicker, look round, hop
  and wave: this once, whatever is wired). `startBrain()` beside `startAssembly()`; skipping and reduced motion as there.
  It may start only when a robot stands, has no brain, and circuit `power` is passed.
- Clicked while it has no brain, it does nothing at all. What the other circuits wake (`setWired`) needs a brain too.
- `RobotView`, where it stands without a brain: naming comes first, as now; then one line that says where it is ("It has no
  brain yet. Make one on the circuit bench.") and one button: "Make its brain" to `pcb-bench`, or "Fit the brain" once `power`
  is passed. With a brain: the line about the circuits, as now.
- `CircuitView`: when `power` passes and the robot has no brain, the button says "Fit it in <name>" and goes to the robot.
- PIP's words (`howToData`, `roomGuide`, `nudges`, `popupRemarks`) tell this order. Rules of the tests stay as they are.
- Tests: the new order, a dark robot stays dark and still, the brain's fitting ends in the same pose as a robot that is loaded
  awake, versions 1 and 2 are read with a brain, startBrain refuses in each wrong case. The browser test for the robot in
  `e2e/smoke.spec.ts` follows the new order ("The arm is fitting: wheels (1/4)").

## Task B: many small pieces, and taking it apart

The models of `robotModels.ts` become named pieces with finer detail (bearings, bolts, cables, tyres, fingers, lenses, boards),
spread apart and named under the pointer as the robot arm is (`props/explode.ts`). To be detailed once A is reviewed.

## Task C: the booth

To be detailed once B is reviewed.

## Rules of this repository

- TypeScript strict, no `any`, no new dependencies. Two spaces, no semicolons, single quotes, trailing commas.
- Comments say why, in plain English, and only where the code cannot. Names are plain words. No em dashes in visible text.
- Never push, never commit: Claude reviews and commits.
