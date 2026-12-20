import { commandRegistry, TOP_LEVEL_COMMANDS } from '../../config/commandNames'
import { ROOM_REGISTRY, TOOL_REGISTRY } from '../../config/system_bridge'
import { isRoomAvailable } from '../../rooms/registry'
import { commands, groups, PIP_SUBCOMMANDS } from '../commands/registry'

export type SkillGroupId =
  | 'basics'
  | 'navigation'
  | 'rooms'
  | 'system'
  | 'pip_ml'
  | 'error_recovery'

export interface CommandKnowledgeEntry {
  command: string
  syntax: string
  args: readonly string[]
  aliases: readonly string[]
  skillGroup: SkillGroupId
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  purpose: { en: string; vi: string }
  examples: readonly string[]
  preconditions: { en: string; vi: string }
  commonErrors: readonly {
    pattern: string
    cause: { en: string; vi: string }
    fix: { en: string; vi: string }
  }[]
}

// Room availability comes from the registry so PIP never repeats a stale online/offline claim.
const onlineRooms = ROOM_REGISTRY.filter(isRoomAvailable)
const offlineRooms = ROOM_REGISTRY.filter(room => !isRoomAvailable(room))
const firstOnline = onlineRooms[0]?.code ?? '01'
const offlineRoomErrors = (verb: string): CommandKnowledgeEntry['commonErrors'] =>
  offlineRooms.map(room => ({
    pattern: `${verb} ${room.code} / ${verb} ${room.slug}`,
    cause: { en: `${room.shortPath} is not open yet.`, vi: `${room.shortPath} chưa mở.` },
    fix: {
      en: "Type 'join lab' to enter the lab, or check 'status'.",
      vi: "Gõ 'join lab' để vào phòng lab, hoặc xem 'status'.",
    },
  }))

/**
 * Structured Softlab Terminal Knowledge Base grounded directly in
 * TOP_LEVEL_COMMANDS, ROOM_REGISTRY, TOOL_REGISTRY, and PIP_SUBCOMMANDS.
 * Never invents commands that do not exist in Softlab.
 */
const detailedEntries: readonly CommandKnowledgeEntry[] = [
  {
    command: 'help',
    syntax: 'help [category]',
    args: [],
    aliases: [],
    skillGroup: 'basics',
    difficulty: 'beginner',
    purpose: {
      en: 'Show command categories or inspect one category.',
      vi: 'Xem các nhóm lệnh hoặc tra cứu một nhóm.',
    },
    examples: ['help', 'pip help'],
    preconditions: { en: 'Available at root terminal or room selector.', vi: 'Khả dụng ở terminal gốc hoặc trình chọn phòng.' },
    commonErrors: [
      {
        pattern: 'hepl / hlep / halp',
        cause: { en: 'Typo in command name.', vi: 'Lỗi chính tả tên lệnh.' },
        fix: { en: "Type 'help' to view the command list.", vi: "Nhập 'help' để xem danh sách lệnh." },
      },
    ],
  },
  {
    command: 'ls',
    syntax: 'ls',
    args: [],
    aliases: ['rooms'],
    skillGroup: 'navigation',
    difficulty: 'beginner',
    purpose: {
      en: `List all Softlab spatial nodes that are open right now (currently ${onlineRooms.map(room => room.shortPath).join(', ') || 'none'}).`,
      vi: `Liệt kê các node không gian Softlab đang mở (hiện có ${onlineRooms.map(room => room.shortPath).join(', ') || 'không có'}).`,
    },
    examples: ['ls', 'rooms'],
    preconditions: { en: 'Available whenever Terminal is unlocked.', vi: 'Khả dụng khi Terminal đang sẵn sàng.' },
    commonErrors: [
      {
        pattern: 'ls -la / dir',
        cause: { en: 'POSIX flags or DOS commands are not needed in Softlab.', vi: 'Softlab không cần cờ POSIX hoặc lệnh DOS.' },
        fix: { en: "Run 'ls' or 'rooms' directly without flags.", vi: "Chạy trực tiếp 'ls' hoặc 'rooms' không cần tham số." },
      },
    ],
  },
  {
    command: 'rooms',
    syntax: 'rooms',
    args: [],
    aliases: ['ls'],
    skillGroup: 'navigation',
    difficulty: 'beginner',
    purpose: {
      en: "List the rooms you can enter right now. Use 'room status' to see every room, including ones still in development.",
      vi: "Liệt kê các phòng có thể vào ngay. Dùng 'room status' để xem mọi phòng, kể cả phòng đang phát triển.",
    },
    examples: ['rooms'],
    preconditions: { en: 'Available at root terminal.', vi: 'Khả dụng tại terminal gốc.' },
    commonErrors: [],
  },
  {
    command: 'joinroom',
    syntax: 'join lab',
    args: ['optional room (01, lab); with one room open, none is needed'],
    // 'join' lets lookups of the taught form 'join lab' (first word 'join') land here.
    aliases: ['join', 'join lab', 'join room', 'enter', 'enterroom', 'cd'],
    skillGroup: 'rooms',
    difficulty: 'beginner',
    purpose: {
      en: 'Enter an online 3D spatial room (currently 01 / lab with real-time computer vision).',
      vi: 'Vào phòng không gian 3D đang trực tuyến (hiện có 01 / lab với thị giác máy tính thời gian thực).',
    },
    examples: ['join lab', 'joinroom'],
    preconditions: {
      en: "Target room must be online. Check with 'rooms' or 'room status'.",
      vi: "Phòng đích phải đang trực tuyến. Kiểm tra bằng 'rooms' hoặc 'room status'.",
    },
    commonErrors: [
      ...offlineRoomErrors('joinroom'),
      {
        pattern: 'enter room',
        cause: { en: "'enter room' is not a command.", vi: "'enter room' không phải là lệnh." },
        fix: { en: "Type 'join lab' to enter the lab.", vi: "Gõ 'join lab' để vào phòng lab." },
      },
    ],
  },
  {
    command: 'enterroom',
    syntax: 'enterroom [node]',
    args: ['optional node (01, lab)'],
    aliases: ['joinroom', 'enter'],
    skillGroup: 'rooms',
    difficulty: 'beginner',
    purpose: {
      en: 'Open the interactive Room Selector UI when called with no args, or enter a room directly.',
      vi: 'Mở giao diện chọn phòng tương tác nếu không có tham số, hoặc vào thẳng phòng được chỉ định.',
    },
    examples: ['enterroom', 'enterroom 01'],
    preconditions: { en: 'Available at root terminal.', vi: 'Khả dụng tại terminal gốc.' },
    commonErrors: [],
  },
  {
    command: 'enter',
    syntax: 'enter [node]',
    args: ['node (01, lab)'],
    aliases: ['joinroom', 'enterroom'],
    skillGroup: 'rooms',
    difficulty: 'beginner',
    purpose: {
      en: 'Shortcut to enter an online room directly.',
      vi: 'Lệnh rút gọn để vào thẳng phòng đang hoạt động.',
    },
    examples: ['enter lab', 'enter 01'],
    preconditions: { en: 'Target room must be online.', vi: 'Phòng đích phải đang trực tuyến.' },
    commonErrors: [],
  },
  {
    command: 'cd',
    syntax: 'cd <node | ~ | ..>',
    args: ['node (lab, 01) or ~ / ..'],
    aliases: ['joinroom', 'back'],
    skillGroup: 'navigation',
    difficulty: 'intermediate',
    purpose: {
      en: 'Navigate into a spatial node (cd lab) or return to root prompt (cd ~ / cd ..).',
      vi: 'Di chuyển vào một node không gian (cd lab) hoặc quay về prompt gốc (cd ~ / cd ..).',
    },
    examples: ['cd lab', 'cd 01', 'cd ..'],
    preconditions: { en: 'Node must exist and be online to enter.', vi: 'Node phải tồn tại và đang trực tuyến để vào.' },
    commonErrors: offlineRoomErrors('cd'),
  },
  {
    command: 'back',
    syntax: 'back',
    args: [],
    aliases: ['exit'],
    skillGroup: 'navigation',
    difficulty: 'beginner',
    purpose: {
      en: 'Close the room selector and return to the root prompt.',
      vi: 'Đóng trình chọn phòng và quay lại prompt gốc.',
    },
    examples: ['back', 'exit'],
    preconditions: { en: 'Active when room selector is open.', vi: 'Có tác dụng khi đang mở trình chọn phòng.' },
    commonErrors: [],
  },
  {
    command: 'exit',
    syntax: 'exit',
    args: [],
    aliases: ['back'],
    skillGroup: 'navigation',
    difficulty: 'beginner',
    purpose: {
      en: 'Return to root prompt from room selector.',
      vi: 'Quay về prompt gốc từ trình chọn phòng.',
    },
    examples: ['exit'],
    preconditions: { en: 'Available anytime at terminal.', vi: 'Khả dụng tại terminal.' },
    commonErrors: [],
  },
  {
    command: 'about',
    syntax: 'about',
    args: [],
    aliases: [],
    skillGroup: 'basics',
    difficulty: 'beginner',
    purpose: {
      en: 'Display overview of the Softlab personal computing environment and creator Casablanca.',
      vi: 'Hiển thị giới thiệu về môi trường Softlab và tác giả Casablanca.',
    },
    examples: ['about'],
    preconditions: { en: 'None.', vi: 'Không yêu cầu điều kiện.' },
    commonErrors: [],
  },
  {
    command: 'neofetch',
    syntax: 'neofetch',
    args: [],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'intermediate',
    purpose: {
      en: 'Show Softlab OS version, kernel stack (Three.js, React, MediaPipe), active nodes, and locale.',
      vi: 'Hiển thị phiên bản Softlab OS, stack hệ thống (Three.js, React, MediaPipe), trạng thái node và ngôn ngữ.',
    },
    examples: ['neofetch'],
    preconditions: { en: 'None.', vi: 'Không yêu cầu điều kiện.' },
    commonErrors: [],
  },
  {
    command: 'history',
    syntax: 'history',
    args: [],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: 'Show the numbered list of commands executed in this Terminal session.',
      vi: 'Hiển thị danh sách đánh số các lệnh đã chạy trong phiên Terminal hiện tại.',
    },
    examples: ['history'],
    preconditions: { en: 'Execute at least one command to populate history.', vi: 'Cần chạy ít nhất một lệnh để có lịch sử.' },
    commonErrors: [],
  },
  {
    command: 'lang',
    syntax: 'lang [en|vi]',
    args: ['en | vi'],
    aliases: ['language'],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: 'List available languages or switch the Softlab interface between English (en) and Vietnamese (vi).',
      vi: 'Xem ngôn ngữ hỗ trợ hoặc chuyển đổi giao diện Softlab giữa tiếng Anh (en) và tiếng Việt (vi).',
    },
    examples: ['lang', 'lang vi', 'lang en'],
    preconditions: { en: 'Only accepts en or vi.', vi: 'Chỉ nhận tham số en hoặc vi.' },
    commonErrors: [
      {
        pattern: 'lang vn / lang vietnamese',
        cause: { en: "Language code must be 'vi' or 'en'.", vi: "Mã ngôn ngữ phải là 'vi' hoặc 'en'." },
        fix: { en: "Run 'lang vi' or 'lang en'.", vi: "Chạy 'lang vi' hoặc 'lang en'." },
      },
    ],
  },
  {
    command: 'language',
    syntax: 'language [en|vi]',
    args: ['en | vi'],
    aliases: ['lang'],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: 'Alias for lang — list or switch interface language.',
      vi: 'Bí danh của lang — xem hoặc đổi ngôn ngữ giao diện.',
    },
    examples: ['language vi', 'language en'],
    preconditions: { en: 'Only accepts en or vi.', vi: 'Chỉ nhận en hoặc vi.' },
    commonErrors: [],
  },
  {
    command: 'whoami',
    syntax: 'whoami',
    args: [],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: 'Print the current Softlab session identity (guest@softlab).',
      vi: 'In danh tính phiên Softlab hiện tại (guest@softlab).',
    },
    examples: ['whoami'],
    preconditions: { en: 'None.', vi: 'Không yêu cầu điều kiện.' },
    commonErrors: [],
  },
  {
    command: 'date',
    syntax: 'date',
    args: [],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: 'Print the current local date and time formatted for the active locale.',
      vi: 'Hiển thị ngày giờ cục bộ theo ngôn ngữ đang chọn.',
    },
    examples: ['date'],
    preconditions: { en: 'None.', vi: 'Không yêu cầu điều kiện.' },
    commonErrors: [],
  },
  {
    command: 'clear',
    syntax: 'clear',
    args: [],
    aliases: ['cls'],
    skillGroup: 'basics',
    difficulty: 'beginner',
    purpose: {
      en: 'Clear all output lines from the Terminal screen.',
      vi: 'Xóa sạch toàn bộ dòng kết quả trên màn hình Terminal.',
    },
    examples: ['clear', 'cls'],
    preconditions: { en: 'None. Ctrl+L does the same.', vi: 'Không yêu cầu điều kiện. Ctrl+L có tác dụng tương tự.' },
    commonErrors: [],
  },
  {
    command: 'status',
    syntax: 'status',
    args: [],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: 'Show Softlab service status: mode, frontend, PIP ML, each open room, API, database, analytics and admin.',
      vi: 'Xem trạng thái dịch vụ Softlab: chế độ, frontend, PIP ML, từng phòng, API, cơ sở dữ liệu, analytics và admin.',
    },
    examples: ['status'],
    preconditions: { en: 'None. Works offline too (rooms run locally).', vi: 'Không yêu cầu điều kiện. Vẫn chạy khi mất mạng (phòng chạy cục bộ).' },
    commonErrors: [
      {
        pattern: 'api offline / degraded',
        cause: { en: 'The control API could not be reached; Terminal and PIP keep working.', vi: 'Không kết nối được API điều khiển; Terminal và PIP vẫn hoạt động.' },
        fix: { en: "Run 'api ping' to measure it, then 'api retry'.", vi: "Chạy 'api ping' để đo, sau đó 'api retry'." },
      },
    ],
  },
  {
    command: 'version',
    syntax: 'version',
    args: [],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: { en: 'Print the Softlab OS name and version.', vi: 'In tên và phiên bản Softlab OS.' },
    examples: ['version', 'neofetch'],
    preconditions: { en: 'None.', vi: 'Không yêu cầu điều kiện.' },
    commonErrors: [],
  },
  {
    command: 'config',
    syntax: 'config',
    args: [],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: "Show current Terminal settings: language, sound and service mode. Change them with 'lang' and 'sound'.",
      vi: "Xem cài đặt Terminal hiện tại: ngôn ngữ, âm thanh và chế độ dịch vụ. Đổi bằng 'lang' và 'sound'.",
    },
    examples: ['config', 'lang vi', 'sound on'],
    preconditions: { en: 'None.', vi: 'Không yêu cầu điều kiện.' },
    commonErrors: [
      {
        pattern: 'config lang vi',
        cause: { en: "'config' only displays settings and takes no arguments.", vi: "'config' chỉ hiển thị cài đặt, không nhận tham số." },
        fix: { en: "Use 'lang vi' or 'sound on' directly.", vi: "Dùng trực tiếp 'lang vi' hoặc 'sound on'." },
      },
    ],
  },
  {
    command: 'sound',
    syntax: 'sound on|off',
    args: ['on | off'],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'beginner',
    purpose: {
      en: 'Turn Terminal keystroke and UI sounds on or off (same as the speaker button in the title bar).',
      vi: 'Bật hoặc tắt âm gõ phím và âm giao diện của Terminal (giống nút loa trên thanh tiêu đề).',
    },
    examples: ['sound on', 'sound off'],
    preconditions: { en: "Needs an argument: 'on' or 'off'.", vi: "Cần tham số: 'on' hoặc 'off'." },
    commonErrors: [
      {
        pattern: 'sound / sound true',
        cause: { en: "Only 'on' or 'off' is accepted.", vi: "Chỉ nhận 'on' hoặc 'off'." },
        fix: { en: "Run 'sound on' or 'sound off'.", vi: "Chạy 'sound on' hoặc 'sound off'." },
      },
    ],
  },
  {
    command: 'api',
    syntax: 'api status | api ping | api retry',
    args: ['status | ping | retry'],
    aliases: [],
    skillGroup: 'system',
    difficulty: 'intermediate',
    purpose: {
      en: "Inspect the control API: 'api status' shows the last check, 'api ping' probes it and measures latency, 'api retry' reconnects.",
      vi: "Kiểm tra API điều khiển: 'api status' xem kết quả gần nhất, 'api ping' thăm dò và đo độ trễ, 'api retry' kết nối lại.",
    },
    examples: ['api status', 'api ping', 'api retry'],
    preconditions: { en: 'In Lite Mode there is no API to reach; the commands report that instead.', vi: 'Ở Lite Mode không có API để kết nối; lệnh sẽ báo điều đó.' },
    commonErrors: [
      {
        pattern: 'api',
        cause: { en: "'api' needs a subcommand.", vi: "'api' cần lệnh con." },
        fix: { en: "Run 'api status', 'api ping' or 'api retry'.", vi: "Chạy 'api status', 'api ping' hoặc 'api retry'." },
      },
    ],
  },
  {
    command: 'room',
    syntax: 'room list | room status | room info <room> | room join <room> | room exit',
    args: ['list | status | info | join | exit'],
    aliases: ['rooms', 'joinroom'],
    skillGroup: 'rooms',
    difficulty: 'intermediate',
    purpose: {
      en: "Long form of the room commands: 'room list' (= rooms) lists open rooms, 'room status' shows every room, 'room info' describes one, 'room join' (= joinroom) enters it.",
      vi: "Dạng đầy đủ của các lệnh phòng: 'room list' (= rooms) liệt kê phòng đang mở, 'room status' xem mọi phòng, 'room info' mô tả một phòng, 'room join' (= joinroom) để vào phòng.",
    },
    examples: ['room list', 'room status', `room info ${firstOnline}`, `joinroom ${firstOnline}`],
    preconditions: { en: 'Joining needs the room to be online.', vi: 'Muốn vào phòng thì phòng phải đang trực tuyến.' },
    commonErrors: offlineRoomErrors('room join'),
  },
  {
    command: 'pip',
    syntax: 'pip [help | ' + groups.map(g => g.name).join(' | ') + ']',
    args: ['subcommand', 'optional args'],
    aliases: [],
    skillGroup: 'pip_ml',
    difficulty: 'intermediate',
    purpose: {
      en: 'Control PIP Machine Learning Companion & Intelligent Terminal Tutor.',
      vi: 'Điều khiển trợ lý học máy PIP và chế độ hướng dẫn Terminal thông minh.',
    },
    examples: ['pip help', 'pip help all'],
    preconditions: { en: 'Runs 100% locally on-device without paid APIs.', vi: 'Chạy 100% cục bộ trên trình duyệt, không cần API trả phí.' },
    commonErrors: [
      {
        pattern: 'pip feedback (without + or -)',
        cause: { en: 'Missing polarity argument.', vi: 'Thiếu tham số đánh giá tích cực/tiêu cực.' },
        fix: { en: "Use 'pip feedback good' or 'pip feedback bad'.", vi: "Dùng 'pip feedback good' hoặc 'pip feedback bad'." },
      },
    ],
  },
  ...groups.map((g): CommandKnowledgeEntry => ({
    command: 'pip ' + g.name,
    syntax: 'pip ' + g.name,
    args: commands.filter(cmd => cmd.group === g.name).map(cmd => 'pip ' + cmd.path),
    aliases: [],
    skillGroup: 'pip_ml',
    difficulty: g.name === 'dev' ? 'advanced' : 'beginner',
    purpose: { en: g.en, vi: g.vi },
    examples: [...new Set(Object.values(g.example).map(example => 'pip ' + example))],
    preconditions: { en: 'Open the Terminal.', vi: 'Mở Terminal.' },
    commonErrors: [],
  })),
] as const

export const TERMINAL_KNOWLEDGE_BASE: readonly CommandKnowledgeEntry[] = [
  ...detailedEntries,
  ...commandRegistry.filter(cmd => !detailedEntries.some(item => item.command === cmd.path))
    .map((cmd): CommandKnowledgeEntry => ({
      command: cmd.path, syntax: cmd.usage, args: [], aliases: cmd.aliases,
      skillGroup: cmd.category === 'WORKSPACE' ? 'rooms' : 'system', difficulty: 'beginner',
      purpose: { en: cmd.en, vi: cmd.vi }, examples: [cmd.usage],
      preconditions: { en: 'Open the Terminal.', vi: 'Mở Terminal.' }, commonErrors: [],
    })),
]

export const VALID_TOP_LEVEL_COMMAND_SET = new Set<string>(TOP_LEVEL_COMMANDS)
export const VALID_PIP_SUBCOMMAND_SET = new Set<string>(PIP_SUBCOMMANDS)

export function getCommandKnowledge(cmd: string): CommandKnowledgeEntry | null {
  const clean = cmd.trim().toLowerCase()
  return (
    TERMINAL_KNOWLEDGE_BASE.find(
      entry => entry.command === clean || entry.aliases.includes(clean),
    ) ?? TERMINAL_KNOWLEDGE_BASE.find(entry => clean.startsWith(entry.command + ' ') && entry.command.includes(' ')) ?? null
  )
}

export function getRoomKnowledgeSummary() {
  return ROOM_REGISTRY.map(r => ({
    id: r.id,
    code: r.code,
    slug: r.slug,
    status: r.status,
    implemented: r.implemented,
    aliases: r.aliases,
    capabilities: r.capabilities,
  }))
}

export function getToolKnowledgeSummary() {
  return TOOL_REGISTRY.map(t => ({
    id: t.id,
    slug: t.slug,
    category: t.category,
    title: t.title,
  }))
}
