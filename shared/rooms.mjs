// Shared Core: Room Registry (Node.js & Frontend compatible)
export const ROOM_REGISTRY = [
  {
    id: 'node_01',
    code: '01',
    slug: 'workspace',
    aliases: ['workspace', 'vision', 'node_01', '01', '1', '01 / workspace', 'node_01 / vision'],
    path: 'node_01 / workspace',
    shortPath: '01 / workspace',
    displayLabel: '01 / workspace',
    implemented: true,
    description: {
      en: 'Interactive 3D Workspace',
      vi: 'Không gian làm việc 3D',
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
