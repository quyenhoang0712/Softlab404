export interface ModelCredit {
  /** The file under /public/models. */
  file: string
  model: string
  /** Left out while the source is still being confirmed: the credit then says so. */
  author?: string
  license?: string
  url?: string
}

/**
 * Sources of the bought models, shown in the bookshelf's popup: every CC BY one must be credited where
 * visitors can see it. Authors, licences and links come from each file's own glTF metadata.
 */
export const MODEL_CREDITS: readonly ModelCredit[] = [
  { file: 'office_monitor__workstation_monitor.glb', model: 'Office Monitor / Workstation Monitor', author: 'DatSketch', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/office-monitor-workstation-monitor-6a7b0147890242418a49f6db26657ab4' },
  { file: 'office_chair_gaming_chair.glb', model: 'Office chair gaming chair', author: 'Chenchanchong', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/office-chair-gaming-chair-c0fbfbd6a3f54dffaba765c52054eb0e' },
  { file: 'speakers_low_poly.glb', model: 'Speakers Low Poly', author: 'Condo', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/speakers-low-poly-b2e3d6ecef4e40d994066416c395bf0a' },
  // Source not confirmed yet: both files were optimised with glTF-Transform, which dropped their
  // glTF metadata (no author, licence or link left in them), and no record of where they came from
  // is in the repository. Until one is confirmed they carry no author, licence or link, and the
  // popup says "source being verified"; fill in all three together once it is.
  { file: 'macbook/source/ASSET.glb', model: 'MacBook' },
  { file: 'mac-studio/source/mac studio2.glb', model: 'Mac Studio' },
  { file: 'turntable.glb', model: 'Turntable', author: 'Mazou', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/turntable-f4a60d727e6c47818f71f312c5b9f78b' },
  { file: 'robot_arm.glb', model: 'Robot Arm', author: 'David06', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/robot-arm-2370f3522d4446eaabd1a319d10b7e22' },
  { file: 'soldering_iron_station.glb', model: 'Soldering Iron Station', author: 'deslancer', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/soldering-iron-station-563f3a638d0e471baef919d0dacf77c3' },
  { file: 'multimeter_-_free.glb', model: 'MultiMeter - FREE', author: 'Mathieu Godard', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/multimeter-free-79ac684e66b34554ba869bd2fc3c2653' },
  { file: 'snake_plant_in_pot__game-ready_3d_model.glb', model: 'Snake Plant in Pot', author: 'CHEN', license: 'CC BY-NC-ND 4.0', url: 'https://sketchfab.com/3d-models/snake-plant-in-pot-game-ready-3d-model-aee11e6a64644d3691a1a4fbe47323ef' },
  { file: 'desk_lamp.glb', model: 'Desk lamp', author: 'KaramellGlass', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/desk-lamp-7377ec591df04445a1aae370017aaa13' },
  { file: 'porsche_911.glb', model: 'Porsche 911', author: 'Arslon.Aminboyv', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/porsche-911-b142254332b14f38ba61f44fcec8d54a' },
  { file: 'keyboard.glb', model: 'Keyboard', author: 'Scarecrow_original', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/keyboard-a36310c1988c4b7abaa63443fcf73b81' },
  { file: 'computermouse.glb', model: 'Computer mouse A4Tech bloody V7', author: 'Prokyovec', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/computer-mouse-a4tech-bloody-v7-69e3f3ec5cc44b14afaa85c53db09c1f' },
  { file: 'electricguitar.glb', model: 'Electric Guitar', author: 'Flow Studio', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/electric-guitar-9b7e233ca9674fcfa1995a9b846d4a4f' },
]
