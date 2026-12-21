// Shared Core: Command Registry (Node.js & Frontend compatible)
export const commandCategories = ['SYSTEM', 'WORKSPACE', 'PIP', 'NETWORK', 'CONFIG']

function command(category, path, vi, en, aliases = [], usage) {
  return { category, path, aliases, vi, en, usage: usage ?? path, acceptsArguments: usage !== undefined }
}

export const commandRegistry = [
  command('SYSTEM', 'help', 'Tra cứu theo nhóm', 'Browse by category', [], 'help [category]'),
  command('SYSTEM', 'status', 'Trạng thái dịch vụ', 'Service status'),
  command('SYSTEM', 'clear', 'Xóa màn hình', 'Clear output', ['cls']),
  command('SYSTEM', 'history', 'Lịch sử lệnh', 'Command history'),
  command('SYSTEM', 'neofetch', 'Thông tin hệ thống', 'System information'),
  command('SYSTEM', 'version', 'Phiên bản Softlab', 'Softlab version'),
  command('SYSTEM', 'about', 'Giới thiệu Softlab', 'About Softlab'),
  command('SYSTEM', 'whoami', 'Danh tính phiên', 'Session identity'),
  command('SYSTEM', 'date', 'Giờ địa phương', 'Local time'),
  command('WORKSPACE', 'room list', 'Danh sách phòng', 'List rooms', ['rooms', 'ls']),
  // 'join lab' is the taught way in: with one room there is nothing to choose, so no argument is needed.
  // 'join room', 'joinroom' and 'enter' keep working for anyone who learned them earlier; a bare
  // 'join' takes a room the way 'joinroom' does ('join 01'), or enters the lab with none.
  command('WORKSPACE', 'room join', 'Vào phòng lab', 'Enter the lab', ['join lab', 'join room', 'joinroom', 'join', 'enter'], 'join lab'),
  command('WORKSPACE', 'room info', 'Thông tin phòng', 'Room details', [], 'room info 01'),
  command('WORKSPACE', 'room exit', 'Về Terminal gốc', 'Return to root', ['back', 'exit']),
  command('WORKSPACE', 'room status', 'Trạng thái các phòng', 'Room availability'),
  command('WORKSPACE', 'enterroom', 'Mở danh sách chọn phòng', 'Open room selector', [], 'enterroom [room]'),
  command('WORKSPACE', 'cd', 'Chuyển phòng hoặc về gốc', 'Change room or return to root', [], 'cd [room|..]'),
  command('PIP', 'pip', 'Trợ lý Terminal', 'Terminal companion', [], 'pip [help]'),
  command('NETWORK', 'api status', 'Kết quả kiểm tra gần nhất', 'Last service check'),
  command('NETWORK', 'api retry', 'Kết nối lại API', 'Retry the API connection'),
  command('NETWORK', 'api ping', 'Kiểm tra API và đo thời gian', 'Probe API and measure duration'),
  command('CONFIG', 'config', 'Xem cấu hình', 'Show settings'),
  command('CONFIG', 'lang', 'Ngôn ngữ giao diện', 'Interface language', ['language'], 'lang [vi|en]'),
  command('CONFIG', 'sound', 'Âm thanh Terminal', 'Terminal sound', [], 'sound on|off'),
]

// First word of every path and alias ('join lab' contributes 'join'): what analytics accepts as a command name.
export const TOP_LEVEL_COMMANDS = [...new Set([...commandRegistry.flatMap(c => [c.path, ...c.aliases].map(p => p.split(' ')[0])), 'secret'])]
