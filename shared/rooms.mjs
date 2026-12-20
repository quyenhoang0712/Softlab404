// Shared Core: Room Registry (Node.js & Frontend compatible)
export const ROOM_REGISTRY = [
  {
    id: 'node_01',
    code: '01',
    slug: 'lab',
    // 'workspace' / 'vision' are legacy aliases: they still resolve, but autocomplete only offers code + slug.
    aliases: ['lab', 'node_01', '01', '1', '01 / lab', 'node_01 / lab', 'workspace', 'vision', '01 / workspace', 'node_01 / workspace', 'node_01 / vision'],
    path: 'node_01 / lab',
    shortPath: '01 / lab',
    displayLabel: '01 / lab',
    implemented: true,
    description: {
      en: 'Interactive 3D Lab',
      vi: 'Phòng lab 3D tương tác',
    },
    status: 'active',
    statusLabel: {
      en: 'online',
      vi: 'trực tuyến',
    },
    capabilities: [
      'Camera',
      'Computer Vision',
      'Real-time Inference',
      'Hand Tracking',
      'Gesture Protocol',
    ],
  },
  {
    id: 'node_02',
    code: '02',
    slug: 'personal',
    aliases: ['personal', 'node_02', '02', '2', '02 / personal', 'node_02 / personal'],
    path: 'node_02 / personal',
    shortPath: '02 / personal',
    displayLabel: '02 / personal',
    implemented: false,
    description: {
      en: 'Personal Room (under development)',
      vi: 'Phòng Cá nhân (đang phát triển)',
    },
    status: 'offline',
    statusLabel: {
      en: 'offline · under development',
      vi: 'ngoại tuyến · đang phát triển',
    },
    capabilities: [],
  },
]
