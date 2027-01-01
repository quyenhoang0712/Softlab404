import type { QuizBankItem } from '../types'

/** Hand-written questions for Python (3 per lesson). */
export const PYTHON_QUIZ: readonly QuizBankItem[] = [
  // Lesson 1: Python đứng ở đâu trong nghề AI Engineer
  {
    lesson: 1,
    question: {
      vi: 'Vì sao trộn dấu tab với dấu cách đầu dòng khiến file Python báo lỗi?',
      en: 'Why does mixing tabs and spaces at line starts break a Python file?',
    },
    choices: [
      {
        vi: 'Trình thông dịch xóa hết dấu tab trước khi chạy code',
        en: 'The interpreter strips all tab characters before running',
      },
      {
        vi: 'Thụt lề quyết định khối lệnh nên trộn sẽ sinh TabError',
        en: 'Indentation defines code blocks, so mixing raises TabError',
      },
      {
        vi: 'Dấu tab chỉ hợp lệ bên trong chuỗi nhiều dòng của Python',
        en: 'Tab characters are only valid inside multiline strings',
      },
    ],
    answer: 1,
    why: {
      vi: 'Python dùng khoảng trắng đầu dòng để chia khối lệnh, nên trộn tab và dấu cách gây TabError hoặc IndentationError.',
      en: 'Python uses leading whitespace to define code blocks, so mixing tabs and spaces triggers TabError or IndentationError.',
    },
  },
  {
    lesson: 1,
    question: {
      vi: 'Vì sao một notebook chạy ổn trên máy cá nhân vẫn có thể hỏng khi gửi sang máy khác?',
      en: 'Why can a notebook that works locally fail when run on another machine?',
    },
    choices: [
      {
        vi: 'Chạy ô lộn thứ tự làm biến cũ còn sót lại trong bộ nhớ',
        en: 'Running cells out of order keeps stale variables in memory',
      },
      {
        vi: 'Notebook tự động lưu biến cục bộ ra ổ đĩa mỗi lần chạy',
        en: 'Notebooks automatically cache local variables onto disk',
      },
      {
        vi: 'File notebook không lưu lại kết quả tính toán của ô cuối',
        en: 'Notebook files drop the computed output of the last cell',
      },
    ],
    answer: 0,
    why: {
      vi: 'Chạy ô không theo thứ tự khiến biến cũ còn sót lại trong bộ nhớ, nên cần khởi động lại và chạy từ đầu.',
      en: 'Out-of-order cell runs leave old variables in memory, so restarting and running top-to-bottom exposes hidden issues.',
    },
  },
  {
    lesson: 1,
    question: {
      vi: 'Điều gì xảy ra nếu đặt tên một script là numpy.py ngay trong thư mục dự án?',
      en: 'What happens if a script is named numpy.py inside the project folder?',
    },
    choices: [
      {
        vi: 'Python tự động đổi tên file sang numpy_local.py khi chạy',
        en: 'Python renames the file to numpy_local.py at runtime',
      },
      {
        vi: 'Hệ điều hành chặn tạo file trùng tên gói đã cài sẵn',
        en: 'The OS blocks creating files matching installed packages',
      },
      {
        vi: 'Python nạp nhầm file cục bộ thay vì thư viện numpy thật',
        en: 'Python imports the local file instead of the real library',
      },
    ],
    answer: 2,
    why: {
      vi: 'Đặt tên file trùng tên thư viện khiến lệnh import ưu tiên nạp file cục bộ thay vì thư viện thật.',
      en: 'Naming a file after a library shadows it, causing Python to import the local script instead of the real package.',
    },
  },

  // Lesson 2: Biến, số và chuỗi
  {
    lesson: 2,
    question: {
      vi: 'Gọi raw.strip() mà không gán kết quả vào biến nào sẽ làm raw thay đổi ra sao?',
      en: 'Calling raw.strip() without assigning the result changes raw how?',
    },
    choices: [
      {
        vi: 'Khoảng trắng hai đầu của raw bị xóa trực tiếp tại chỗ',
        en: 'Leading and trailing spaces on raw are removed in place',
      },
      {
        vi: 'Python báo lỗi TypeError vì thiếu biến nhận giá trị trả về',
        en: 'Python raises TypeError for discarding a return value',
      },
      {
        vi: 'Giá trị của raw giữ nguyên vì hàm chuỗi trả về chuỗi mới',
        en: 'raw stays unchanged because string methods return a new one',
      },
    ],
    answer: 2,
    why: {
      vi: 'Các phương thức chuỗi như strip() luôn trả về chuỗi mới và không sửa chuỗi gốc, nên phải gán lại kết quả.',
      en: 'String methods like strip() return a new string without mutating the original, so the result must be reassigned.',
    },
  },
  {
    lesson: 2,
    question: {
      vi: 'Vì sao không nên dùng kiểu float thông thường để tính tiền thật trong Python?',
      en: 'Why should standard float arithmetic be avoided for real money calculations?',
    },
    choices: [
      {
        vi: 'Kiểu float không hỗ trợ phép nhân hoặc chia với số nguyên',
        en: 'Floats cannot be multiplied or divided by integer values',
      },
      {
        vi: 'Số thực có sai số biểu diễn nên 0.1 + 0.2 không bằng 0.3',
        en: 'Binary floats are imprecise, so 0.1 + 0.2 does not equal 0.3',
      },
      {
        vi: 'Số thực tự làm tròn xuống hai chữ số lẻ khi lưu vào biến',
        en: 'Floats silently round down to two decimals when stored',
      },
    ],
    answer: 1,
    why: {
      vi: 'Số thực nhị phân không chính xác tuyệt đối (0.1 + 0.2 thành 0.30000000000000004), nên tính tiền thật cần dùng decimal.',
      en: 'Binary floats have tiny rounding errors like 0.1 + 0.2 != 0.3, so real financial math should use decimal.',
    },
  },
  {
    lesson: 2,
    question: {
      vi: 'Phép tính 7 / 2 khác gì với 7 // 2 trong Python?',
      en: 'How does 7 / 2 differ from 7 // 2 in Python?',
    },
    choices: [
      {
        vi: '7 / 2 ra số thực 3.5, còn 7 // 2 ra phần nguyên 3',
        en: '7 / 2 yields float 3.5, while 7 // 2 yields integer 3',
      },
      {
        vi: '7 / 2 lấy phần dư 1, còn 7 // 2 ra kết quả số thực 3.5',
        en: '7 / 2 returns remainder 1, while 7 // 2 returns float 3.5',
      },
      {
        vi: '7 / 2 làm tròn lên 4, còn 7 // 2 giữ nguyên dạng chuỗi',
        en: '7 / 2 rounds up to 4, while 7 // 2 returns a text string',
      },
    ],
    answer: 0,
    why: {
      vi: 'Toán tử / luôn chia ra số thực (3.5), còn // chia lấy phần nguyên (3) và % mới lấy phần dư.',
      en: 'The / operator always performs float division (3.5), whereas // returns the integer quotient (3).',
    },
  },

  // Lesson 3: List và tuple: dãy có thứ tự
  {
    lesson: 3,
    question: {
      vi: 'Sau đoạn a = [1, 2]; b = a; b.append(3), giá trị của a là gì và vì sao?',
      en: 'After a = [1, 2]; b = a; b.append(3), what is a and why?',
    },
    choices: [
      {
        vi: '[1, 2, 3] vì cả a và b cùng trỏ vào một list duy nhất',
        en: '[1, 2, 3] because a and b both reference the same list',
      },
      {
        vi: '[1, 2] vì phép gán b = a tự động tạo một bản sao riêng',
        en: '[1, 2] because assigning b = a automatically copies it',
      },
      {
        vi: 'Báo lỗi vì không thể sửa list khi đã có hai tên cùng trỏ',
        en: 'Raises an error when mutating a list with two references',
      },
    ],
    answer: 0,
    why: {
      vi: 'Gán b = a không sao chép dữ liệu mà chỉ gắn thêm nhãn vào cùng list; muốn bản riêng phải gọi a.copy().',
      en: 'Assigning b = a binds a second name to the same list rather than copying it; use a.copy() for an independent copy.',
    },
  },
  {
    lesson: 3,
    question: {
      vi: 'Vì sao viết scores = scores.sort() làm mất sạch dữ liệu của list scores?',
      en: 'Why does writing scores = scores.sort() wipe out the list in scores?',
    },
    choices: [
      {
        vi: 'Hàm sort() chỉ hoạt động trên tuple chứ không hỗ trợ list',
        en: 'sort() only works on tuples and rejects mutable lists',
      },
      {
        vi: 'Hàm sort() xóa các phần tử trùng lặp rồi trả về list rỗng',
        en: 'sort() removes duplicate values and returns an empty list',
      },
      {
        vi: 'Hàm sort() sắp xếp tại chỗ và luôn trả về giá trị None',
        en: 'sort() mutates the list in place and always returns None',
      },
    ],
    answer: 2,
    why: {
      vi: 'sort() sửa trực tiếp list gốc và trả về None nên gán lại sẽ ghi đè biến thành None; cần list mới hãy dùng sorted().',
      en: 'sort() sorts in place and returns None, overwriting scores; use sorted(scores) when a new sorted list is needed.',
    },
  },
  {
    lesson: 3,
    question: {
      vi: 'Cách viết nào tạo ra một tuple chỉ có một phần tử là số 5 trong Python?',
      en: 'How is a single-element tuple containing 5 written in Python?',
    },
    choices: [
      {
        vi: 'Viết (5) vì dấu ngoặc tròn tự ép giá trị thành tuple',
        en: 'Write (5) because parentheses alone always create a tuple',
      },
      {
        vi: 'Viết (5,) vì tuple một phần tử bắt buộc phải có dấu phẩy',
        en: 'Write (5,) because one-element tuples need a comma',
      },
      {
        vi: 'Viết [5,] vì dấu phẩy cuối chỉ hợp lệ trong ngoặc vuông',
        en: 'Write [5,] because trailing commas only work in brackets',
      },
    ],
    answer: 1,
    why: {
      vi: 'Trong Python, (5) chỉ là số 5 nằm trong ngoặc nhóm biểu thức, còn (5,) có dấu phẩy mới là tuple một phần tử.',
      en: 'In Python, (5) is just the integer 5 in grouping parentheses, whereas the trailing comma in (5,) creates a tuple.',
    },
  },

  // Lesson 4: Dict và set: tra cứu tức thì
  {
    lesson: 4,
    question: {
      vi: 'Vì sao khóa của dict phải là kiểu bất biến như chuỗi, số hoặc tuple?',
      en: 'Why must dict keys be immutable types like strings, numbers, or tuples?',
    },
    choices: [
      {
        vi: 'Dict sắp xếp mọi khóa theo bảng chữ cái trước khi lưu trữ',
        en: 'Dicts sort every key alphabetically before storing items',
      },
      {
        vi: 'Dict dùng bảng băm tính vị trí lưu trữ từ chính giá trị khóa',
        en: 'Dicts use a hash table computing slots from key values',
      },
      {
        vi: 'Python chỉ cấp phát đủ bộ nhớ cho khóa có độ dài cố định',
        en: 'Python only allocates memory for fixed-length dict keys',
      },
    ],
    answer: 1,
    why: {
      vi: 'Dict dùng bảng băm để tra cứu tức thì dựa trên giá trị khóa, nên khóa không được thay đổi sau khi cất vào.',
      en: 'Dicts rely on a hash table that maps each key’s value to its storage slot, so keys cannot mutate after insertion.',
    },
  },
  {
    lesson: 4,
    question: {
      vi: 'Cặp ngoặc nhọn rỗng {} tạo ra kiểu dữ liệu nào, và tạo set rỗng bằng cách nào?',
      en: 'What type does {} create, and how is an empty set created instead?',
    },
    choices: [
      {
        vi: '{} tạo set rỗng, còn dict rỗng phải viết là dict()',
        en: '{} creates an empty set; an empty dict requires dict()',
      },
      {
        vi: '{} tự đổi thành list hoặc set tùy phần tử thêm vào đầu tiên',
        en: '{} becomes a dict or set based on the first item added',
      },
      {
        vi: '{} tạo dict rỗng, còn set rỗng phải viết là set()',
        en: '{} creates an empty dict; an empty set requires set()',
      },
    ],
    answer: 2,
    why: {
      vi: 'Trong Python, {} luôn là dict rỗng; muốn tạo tập hợp rỗng không trùng phần tử thì phải gọi set().',
      en: 'In Python, {} always creates an empty dict, so an empty set must be initialized with set().',
    },
  },
  {
    lesson: 4,
    question: {
      vi: 'Khi khóa có thể vắng mặt trong dict, vì sao nên dùng user.get("email", "") thay cho user["email"]?',
      en: 'When a key may be absent, why prefer user.get("email", "") over user["email"]?',
    },
    choices: [
      {
        vi: 'get() trả giá trị dự phòng thay vì dừng bằng KeyError',
        en: 'get() returns a fallback instead of raising KeyError',
      },
      {
        vi: 'get() tự động thêm khóa mới vào dict gốc để lần sau dùng',
        en: 'get() automatically inserts the missing key into the dict',
      },
      {
        vi: 'get() tra cứu nhanh hơn ngoặc vuông khi dict có nhiều khóa',
        en: 'get() looks up keys faster than brackets on large dicts',
      },
    ],
    answer: 0,
    why: {
      vi: 'Truy cập ngoặc vuông vào khóa không tồn tại sẽ ném KeyError, còn get() trả về giá trị mặc định an toàn.',
      en: 'Bracket lookup raises KeyError on missing keys, whereas get() safely returns the provided fallback value.',
    },
  },

  // Lesson 5: Rẽ nhánh và vòng lặp
  {
    lesson: 5,
    question: {
      vi: 'Vì sao viết if not x: dễ gây lỗi khi kiểm tra tham số số có bị thiếu (None) hay không?',
      en: 'Why is if not x: risky when checking if a numeric argument is None?',
    },
    choices: [
      {
        vi: 'Toán tử not không chạy được với giá trị None trong Python',
        en: 'The not operator raises a TypeError when given None',
      },
      {
        vi: 'Biểu thức if not x chỉ kiểm tra được chuỗi và list rỗng',
        en: 'if not x only checks emptiness on strings and lists',
      },
      {
        vi: 'Số 0 cũng bị coi là sai nên giá trị hợp lệ bị nhầm là thiếu',
        en: 'Zero is also falsy, so valid 0 gets treated as missing',
      },
    ],
    answer: 2,
    why: {
      vi: 'Python coi 0, chuỗi rỗng và None đều là sai, nên khi 0 là giá trị hợp lệ phải kiểm tra rõ bằng x is None.',
      en: 'Python treats 0, empty containers, and None as falsy, so checking x is None avoids misclassifying valid zeros.',
    },
  },
  {
    lesson: 5,
    question: {
      vi: 'Điều gì xảy ra nếu xóa phần tử của một list ngay trong lúc đang duyệt for qua chính nó?',
      en: 'What goes wrong if elements are deleted from a list while iterating over it?',
    },
    choices: [
      {
        vi: 'Vị trí dịch chuyển khiến vòng lặp nhảy cóc qua phần tử',
        en: 'Shifting indices cause the loop to skip over elements',
      },
      {
        vi: 'Python tự sao chép list sang bản tạm nên không có tác động',
        en: 'Python snapshots the list first, so nothing is affected',
      },
      {
        vi: 'Vòng lặp luôn chạy ngược từ cuối về đầu để bù vị trí xóa',
        en: 'The loop reverses direction to compensate for deletions',
      },
    ],
    answer: 0,
    why: {
      vi: 'Xóa phần tử giữa vòng lặp làm lệch chỉ số và khiến vòng for bỏ sót phần tử kế; cách an toàn là tạo list mới.',
      en: 'Mutating a list during iteration shifts indices and skips items; building a new filtered list avoids the bug.',
    },
  },
  {
    lesson: 5,
    question: {
      vi: 'Vì sao vòng lặp while thử lại API với exponential backoff luôn phải đặt giới hạn số lần?',
      en: 'Why must a while retry loop with exponential backoff always cap attempts?',
    },
    choices: [
      {
        vi: 'Python cấm vòng lặp while chạy quá mười lần liên tiếp',
        en: 'Python forbids while loops from running over ten turns',
      },
      {
        vi: 'Không có trần, lỗi kéo dài khiến vòng lặp chạy mãi tốn tiền',
        en: 'Uncapped retries loop forever on failures and burn budget',
      },
      {
        vi: 'Thời gian chờ nhân đôi sẽ tràn bộ nhớ sau đúng ba lượt',
        en: 'Doubling the wait overflows memory after three tries',
      },
    ],
    answer: 1,
    why: {
      vi: 'Không có trần số lần thử thì lỗi không tự hết sẽ khiến vòng while lặp vô hạn và phát sinh chi phí gọi API thật.',
      en: 'Without an attempt cap, a persistent failure traps the while loop indefinitely and can incur real API costs.',
    },
  },

  // Lesson 6: Hàm: đóng gói việc hay làm
  {
    lesson: 6,
    question: {
      vi: 'Vì sao khai báo def remember(item, box=[]): gây lỗi âm thầm qua các lần gọi?',
      en: 'Why does def remember(item, box=[]): cause a subtle bug across calls?',
    },
    choices: [
      {
        vi: 'List mặc định chỉ tạo một lần và dùng chung mọi lần gọi',
        en: 'The default list is created once and shared across calls',
      },
      {
        vi: 'Python cấm truyền list vào tham số thứ hai của một hàm',
        en: 'Python forbids passing lists as a second parameter',
      },
      {
        vi: 'Hàm sẽ tự xóa sạch nội dung của box ngay trước khi return',
        en: 'The function clears box automatically right before return',
      },
    ],
    answer: 0,
    why: {
      vi: 'Giá trị mặc định dạng list chỉ khởi tạo một lần lúc định nghĩa hàm nên giữ lại phần tử cũ; hãy đặt box=None.',
      en: 'A mutable default list is allocated once at definition time and persists between calls; default to None instead.',
    },
  },
  {
    lesson: 6,
    question: {
      vi: 'Vì sao hàm tính toán nên dùng return thay vì chỉ gọi print() bên trong?',
      en: 'Why should a calculation function use return instead of only calling print()?',
    },
    choices: [
      {
        vi: 'Lệnh print() chỉ hiển thị được chuỗi chứ không in được số',
        en: 'print() can only display strings and fails on numbers',
      },
      {
        vi: 'print() chỉ hiện lên màn hình và trả None, không dùng lại',
        en: 'print() only writes to screen and returns None to callers',
      },
      {
        vi: 'Lệnh return chạy nhanh hơn print() nhờ bỏ qua kiểm tra kiểu',
        en: 'return runs faster than print() by skipping type checks',
      },
    ],
    answer: 1,
    why: {
      vi: 'print() chỉ in ra màn hình và khiến hàm trả về None, nên các bước phía sau không nhận được kết quả để xử lý tiếp.',
      en: 'print() only displays output while returning None, leaving callers with no value to pass into later steps.',
    },
  },
  {
    lesson: 6,
    question: {
      vi: 'Cú pháp call_model("Chào", **settings) làm gì khi settings là một dict?',
      en: 'What does call_model("Hi", **settings) do when settings is a dict?',
    },
    choices: [
      {
        vi: 'Truyền nguyên dict settings làm một tham số vị trí duy nhất',
        en: 'Passes the entire settings dict as one positional argument',
      },
      {
        vi: 'Chuyển toàn bộ khóa và giá trị của dict thành một chuỗi JSON',
        en: 'Serializes every key and value into a single JSON string',
      },
      {
        vi: 'Bung từng cặp khóa-giá trị thành các tham số gọi theo tên',
        en: 'Unpacks each key-value pair into named keyword arguments',
      },
    ],
    answer: 2,
    why: {
      vi: 'Toán tử ** bung các cặp khóa và giá trị trong dict thành các tham số có tên khi truyền vào hàm.',
      en: 'The ** operator unpacks a dictionary’s key-value pairs into keyword arguments for the target function.',
    },
  },

  // Lesson 7: Viết gọn kiểu Python
  {
    lesson: 7,
    question: {
      vi: 'Mặc định zip(a, b) xử lý ra sao khi hai list a và b có độ dài khác nhau?',
      en: 'By default, how does zip(a, b) handle two lists of different lengths?',
    },
    choices: [
      {
        vi: 'Tự điền giá trị None vào dãy ngắn hơn cho bằng độ dài nhau',
        en: 'Pads the shorter list with None until lengths match',
      },
      {
        vi: 'Dừng lại ở dãy ngắn hơn và âm thầm bỏ qua phần thừa còn lại',
        en: 'Stops at the shorter list and silently drops extra items',
      },
      {
        vi: 'Lập tức báo lỗi ValueError để ngăn lệch dữ liệu khi ghép cặp',
        en: 'Immediately raises ValueError to stop mismatched pairs',
      },
    ],
    answer: 1,
    why: {
      vi: 'Mặc định zip() dừng theo dãy ngắn nhất và bỏ lặng lẽ phần dư; thêm strict=True nếu muốn báo lỗi khi lệch độ dài.',
      en: 'zip() truncates silently to the shortest input by default; pass strict=True to raise an error on length mismatch.',
    },
  },
  {
    lesson: 7,
    question: {
      vi: 'Trong biểu thức gộp dict default | custom, nếu trùng khóa thì giá trị nào được giữ lại?',
      en: 'In the dict merge default | custom, which value wins on duplicate keys?',
    },
    choices: [
      {
        vi: 'Giá trị của dict bên phải (custom) ghi đè lên bên trái',
        en: 'The right-hand dict (custom) overrides the left-hand one',
      },
      {
        vi: 'Giá trị của dict bên trái (default) luôn được ưu tiên giữ',
        en: 'The left-hand dict (default) is always preserved intact',
      },
      {
        vi: 'Python gộp cả hai giá trị trùng khóa thành một tuple mới',
        en: 'Python combines both duplicate values into a new tuple',
      },
    ],
    answer: 0,
    why: {
      vi: 'Toán tử | khi gộp hai dict luôn cho dict nằm bên phải thắng khi có khóa trùng tên.',
      en: 'With the dict merge operator |, keys from the right-hand dictionary overwrite matching keys from the left.',
    },
  },
  {
    lesson: 7,
    question: {
      vi: 'Vì sao không nên viết list comprehension chỉ để gọi print() cho từng phần tử?',
      en: 'Why avoid using a list comprehension purely to call print() on each item?',
    },
    choices: [
      {
        vi: 'Hàm print() không được phép gọi bên trong cặp ngoặc vuông',
        en: 'Calling print() inside square brackets is a syntax error',
      },
      {
        vi: 'List comprehension không bảo đảm thứ tự in từ đầu tới cuối',
        en: 'List comprehensions do not preserve left-to-right order',
      },
      {
        vi: 'Comprehension sinh ra để tạo dữ liệu; tác vụ chỉ in hợp for',
        en: 'Comprehensions build data; side effects fit a plain for',
      },
    ],
    answer: 2,
    why: {
      vi: 'List comprehension tạo ra một list các giá trị None thừa thãi; muốn thực hiện hành động lặp thì dùng vòng for thường.',
      en: 'Comprehensions allocate a throwaway list of None values; use a regular for loop for pure side effects.',
    },
  },

  // Lesson 8: File, JSON và JSONL
  {
    lesson: 8,
    question: {
      vi: 'Vì sao định dạng JSONL thường hợp với tập dữ liệu AI lớn hơn một file JSON mảng khổng lồ?',
      en: 'Why is JSONL often better than one huge JSON array for large AI datasets?',
    },
    choices: [
      {
        vi: 'JSONL tự động nén dữ liệu xuống còn một nửa dung lượng gốc',
        en: 'JSONL automatically compresses files to half their size',
      },
      {
        vi: 'JSONL giữ nguyên được kiểu tuple và khóa số nguyên Python',
        en: 'JSONL natively preserves Python tuples and integer keys',
      },
      {
        vi: 'Mỗi dòng là một JSON độc lập, dễ ghi nối và đọc từng dòng',
        en: 'Each line is standalone JSON, allowing append and streaming',
      },
    ],
    answer: 2,
    why: {
      vi: 'Vì mỗi dòng JSONL là một mẫu riêng, ta có thể thêm mẫu mới ở cuối file và đọc dần từng dòng mà không nạp hết vào RAM.',
      en: 'Because every JSONL line is an independent record, new samples can be appended and giant files streamed line by line.',
    },
  },
  {
    lesson: 8,
    question: {
      vi: 'Điều gì xảy ra ngay khi mở một file đã có sẵn dữ liệu bằng chế độ "w"?',
      en: 'What happens immediately when opening an existing file with mode "w"?',
    },
    choices: [
      {
        vi: 'Nội dung mới sẽ được ghi nối tiếp ngay cuối file cũ',
        en: 'New data is appended directly after the existing content',
      },
      {
        vi: 'Toàn bộ nội dung cũ bị xóa sạch ngay cả khi chưa ghi gì',
        en: 'Existing contents are erased immediately before any write',
      },
      {
        vi: 'Python báo lỗi FileExistsError để tránh mất dữ liệu cũ',
        en: 'Python raises FileExistsError to protect existing files',
      },
    ],
    answer: 1,
    why: {
      vi: 'Chế độ "w" xóa trắng nội dung cũ ngay lúc mở file; muốn giữ dữ liệu cũ và ghi thêm cuối file thì dùng chế độ "a".',
      en: 'Mode "w" truncates the file to zero length upon opening; use mode "a" to append without erasing prior content.',
    },
  },
  {
    lesson: 8,
    question: {
      vi: 'Khi lưu một dict chứa tuple và khóa số nguyên ra JSON rồi đọc lại, dữ liệu đổi ra sao?',
      en: 'What changes after saving a dict with tuples and int keys to JSON and reloading?',
    },
    choices: [
      {
        vi: 'Tuple biến thành list và khóa dạng số biến thành chuỗi',
        en: 'Tuples become lists and numeric keys turn into strings',
      },
      {
        vi: 'Cả tuple lẫn khóa số nguyên giữ nguyên đúng kiểu ban đầu',
        en: 'Both tuples and integer keys keep their exact Python types',
      },
      {
        vi: 'json.dumps() báo lỗi và từ chối lưu nếu dict chứa tuple',
        en: 'json.dumps() raises an error whenever a dict holds tuples',
      },
    ],
    answer: 0,
    why: {
      vi: 'Định dạng JSON không có kiểu tuple và chỉ cho khóa là chuỗi, nên khi đọc lại tuple thành list còn khóa số thành chuỗi.',
      en: 'JSON lacks a tuple type and requires string object keys, so round-tripping converts tuples to lists and int keys to strings.',
    },
  },

  // Lesson 9: Lỗi: đọc hiểu và xử lý
  {
    lesson: 9,
    question: {
      vi: 'Vì sao viết khối except: trống hoặc except Exception: pass rất nguy hiểm khi gỡ lỗi?',
      en: 'Why is a bare except: or except Exception: pass dangerous when debugging?',
    },
    choices: [
      {
        vi: 'Nuốt cả lỗi gõ sai và biến sự cố thành kết quả sai âm thầm',
        en: 'It swallows typos and turns crashes into silent bad results',
      },
      {
        vi: 'Python chạy chậm hơn mười lần khi mã nguồn có khối except',
        en: 'Python runs ten times slower whenever an except block exists',
      },
      {
        vi: 'Khối except trống tự động khởi động lại toàn bộ chương trình',
        en: 'A bare except automatically restarts the entire program',
      },
    ],
    answer: 0,
    why: {
      vi: 'Bắt mọi lỗi rồi im lặng sẽ che giấu cả lỗi gõ nhầm tên biến, khiến lỗi rõ ràng biến thành sai sót âm thầm khó truy vết.',
      en: 'Swallowing all exceptions hides unrelated bugs like typos and turns clear failures into silent wrong behavior.',
    },
  },
  {
    lesson: 9,
    question: {
      vi: 'Vì sao không nên tự động thử lại các hành động như trừ tiền hoặc gửi email khi mất phản hồi?',
      en: 'Why should failed payment or email calls not be blindly retried on timeout?',
    },
    choices: [
      {
        vi: 'Lỗi mạng không bao giờ xảy ra với các dịch vụ gửi email',
        en: 'Network errors cannot occur during email or billing calls',
      },
      {
        vi: 'Hàm time.sleep() không hoạt động bên trong khối except',
        en: 'time.sleep() is blocked from running inside except blocks',
      },
      {
        vi: 'Lần gọi đầu có thể đã thành công dù chưa nhận được hồi đáp',
        en: 'The first request may have succeeded despite a lost reply',
      },
    ],
    answer: 2,
    why: {
      vi: 'Với thao tác không lặp lại an toàn, lần gọi đầu có thể đã thực thi xong mà phản hồi bị rớt, nên thử lại sẽ gây lặp giao dịch.',
      en: 'Non-idempotent actions may already have executed before the response dropped, so blindly retrying can duplicate them.',
    },
  },
  {
    lesson: 9,
    question: {
      vi: 'Khi Python in ra một traceback nhiều dòng, nên đọc từ vị trí nào trước tiên?',
      en: 'When Python prints a multi-line traceback, where should reading start?',
    },
    choices: [
      {
        vi: 'Từ dòng đầu tiên vì tên loại lỗi luôn đặt ở ngay đỉnh',
        en: 'From the top line because the error type is printed first',
      },
      {
        vi: 'Từ dòng cuối lên vì dòng cuối nêu rõ loại lỗi và lý do',
        en: 'From the bottom up since the last line names error and cause',
      },
      {
        vi: 'Từ dòng giữa vì nơi đó chứa tên thư viện bị thiếu cài đặt',
        en: 'From the middle line showing any missing library names',
      },
    ],
    answer: 1,
    why: {
      vi: 'Dòng cuối của traceback cho biết loại lỗi cùng nguyên nhân, còn dòng ngay phía trên chỉ ra vị trí xảy ra lỗi.',
      en: 'The final traceback line gives the exception type and reason, with the exact failing line right above it.',
    },
  },

  // Lesson 10: Thư viện, môi trường ảo và khóa bí mật
  {
    lesson: 10,
    question: {
      vi: 'Đặt lệnh gọi main() dưới if __name__ == "__main__": mang lại tác dụng gì?',
      en: 'What does guarding main() under if __name__ == "__main__": accomplish?',
    },
    choices: [
      {
        vi: 'Giúp Python tự động nạp biến môi trường từ file .env trước',
        en: 'Makes Python auto-load environment variables from .env',
      },
      {
        vi: 'Ngăn main() tự chạy khi file này được module khác import',
        en: 'Stops main() from running when another file imports it',
      },
      {
        vi: 'Cho phép chạy đồng thời nhiều hàm main() trên nhiều luồng',
        en: 'Allows multiple main() functions to run across threads',
      },
    ],
    answer: 1,
    why: {
      vi: 'Khối này bảo đảm main() chỉ thực thi khi chạy trực tiếp file đó, không chạy ngoài ý muốn lúc bị file khác import.',
      en: 'This guard runs main() only when the file is executed directly, preventing side effects when imported as a module.',
    },
  },
  {
    lesson: 10,
    question: {
      vi: 'Nếu lỡ đưa khóa API lên GitHub rồi tạo commit xóa đi, việc bắt buộc cần làm là gì?',
      en: 'If an API key was pushed to GitHub and deleted in a later commit, what must be done?',
    },
    choices: [
      {
        vi: 'Chỉ cần thêm dòng .env vào .gitignore là khóa đã an toàn',
        en: 'Adding .env to .gitignore makes the pushed key safe again',
      },
      {
        vi: 'Đổi tên biến chứa khóa trong code sang một tên khác khó đoán',
        en: 'Rename the variable holding the key to something obscure',
      },
      {
        vi: 'Hủy khóa đó ngay trên trang dịch vụ và tạo một khóa mới',
        en: 'Revoke that key at the provider and generate a new one',
      },
    ],
    answer: 2,
    why: {
      vi: 'Xóa khóa ở commit sau không xóa nó khỏi lịch sử Git, nên phải thu hồi khóa lộ và cấp khóa mới ngay lập tức.',
      en: 'Deleting a key in a new commit leaves it exposed in Git history, so it must be revoked and rotated immediately.',
    },
  },
  {
    lesson: 10,
    question: {
      vi: 'Vì sao mỗi dự án Python nên dùng một môi trường ảo (.venv) riêng biệt?',
      en: 'Why should each Python project have its own virtual environment (.venv)?',
    },
    choices: [
      {
        vi: 'Tránh xung đột phiên bản thư viện giữa các dự án khác nhau',
        en: 'Prevents conflicting library versions across projects',
      },
      {
        vi: 'Thư viện chuẩn như math và json chỉ chạy được trong .venv',
        en: 'Standard modules like math and json only run inside .venv',
      },
      {
        vi: 'Môi trường ảo tự mã hóa mọi khóa API được ghi trong code',
        en: 'Virtual environments encrypt any API keys hardcoded in code',
      },
    ],
    answer: 0,
    why: {
      vi: 'Hai dự án có thể cần hai phiên bản khác nhau của cùng một thư viện, nên cài tách trong từng .venv giúp không làm hỏng nhau.',
      en: 'Projects often require incompatible versions of the same package, so per-project venvs keep dependencies isolated.',
    },
  },

  // Lesson 11: Lớp và dataclass
  {
    lesson: 11,
    question: {
      vi: 'Trong @dataclass, vì sao trường list mặc định cần dùng field(default_factory=list)?',
      en: 'In a @dataclass, why should a default list field use field(default_factory=list)?',
    },
    choices: [
      {
        vi: 'Để ép mọi phần tử trong list phải có cùng kiểu chuỗi str',
        en: 'To enforce that every element inside the list is a string',
      },
      {
        vi: 'Để tự động sắp xếp các phần tử ngay khi tạo đối tượng mới',
        en: 'To sort the list elements automatically on instantiation',
      },
      {
        vi: 'Để tạo list mới cho từng đối tượng thay vì dùng chung list',
        en: 'To allocate a fresh list per instance rather than share one',
      },
    ],
    answer: 2,
    why: {
      vi: 'default_factory=list tạo một list mới cho mỗi đối tượng, tránh bẫy dùng chung một list mặc định giữa nhiều đối tượng.',
      en: 'default_factory=list builds a new list for each instance, avoiding a shared mutable list across all instances.',
    },
  },
  {
    lesson: 11,
    question: {
      vi: 'Điều gì xảy ra nếu khai báo một list trực tiếp dưới tên lớp thay vì gắn vào self trong __init__?',
      en: 'What happens when a list is defined on the class body instead of on self in __init__?',
    },
    choices: [
      {
        vi: 'Mọi đối tượng tạo từ lớp đó đều dùng chung một list duy nhất',
        en: 'All instances created from that class share the same list',
      },
      {
        vi: 'Đối tượng không thể gọi phương thức append() trên list đó',
        en: 'Instances cannot call append() on a class-level list',
      },
      {
        vi: 'Python tự tạo bản sao list riêng cho từng đối tượng',
        en: 'Python automatically clones the list for each new instance',
      },
    ],
    answer: 0,
    why: {
      vi: 'Thuộc tính list đặt ngay thân lớp thuộc về bản thiết kế lớp chung, nên sửa từ một đối tượng sẽ ảnh hưởng mọi đối tượng khác.',
      en: 'A list defined directly on the class body is shared across every instance, so mutating it affects them all.',
    },
  },
  {
    lesson: 11,
    question: {
      vi: 'Trường hợp nào phù hợp nhất để chọn @dataclass thay vì hàm thường hoặc lớp đầy đủ?',
      en: 'When is a @dataclass a better fit than a plain function or a full custom class?',
    },
    choices: [
      {
        vi: 'Khi chỉ cần nhận đầu vào, tính toán nhanh rồi trả kết quả',
        en: 'When running a stateless calculation from input to output',
      },
      {
        vi: 'Khi đối tượng chủ yếu gom vài trường dữ liệu có cấu trúc',
        en: 'When an object mainly bundles a few structured data fields',
      },
      {
        vi: 'Khi cần kế thừa nhiều tầng sâu để chia sẻ vài dòng code ngắn',
        en: 'When building deep inheritance trees to reuse short helpers',
      },
    ],
    answer: 1,
    why: {
      vi: 'Hàm hợp với xử lý không trạng thái, lớp hợp với trạng thái kèm nhiều thao tác, còn dataclass gọn nhất cho lớp chở dữ liệu.',
      en: 'Stateless logic suits functions, stateful behavior suits classes, and @dataclass removes boilerplate for data containers.',
    },
  },

  // Lesson 12: Type hints và Pydantic
  {
    lesson: 12,
    question: {
      vi: 'Điều gì xảy ra lúc chạy nếu gọi một hàm có type hint k: int nhưng lại truyền chuỗi vào?',
      en: 'What happens at runtime if a function annotated with k: int receives a string?',
    },
    choices: [
      {
        vi: 'Python không tự chặn theo type hint mà vẫn chạy tiếp',
        en: 'Python ignores the hint at runtime and executes anyway',
      },
      {
        vi: 'Python lập tức ném ValidationError trước khi vào thân hàm',
        en: 'Python immediately raises ValidationError before entry',
      },
      {
        vi: 'Python tự động ép mọi chuỗi bất kỳ sang số nguyên an toàn',
        en: 'Python automatically coerces any string into a safe int',
      },
    ],
    answer: 0,
    why: {
      vi: 'Type hint chỉ hỗ trợ người đọc và công cụ kiểm tra tĩnh; Python không ép kiểm tra kiểu lúc chạy nếu không dùng Pydantic.',
      en: 'Type hints assist readers and static tools, but Python does not enforce them at runtime without a validator like Pydantic.',
    },
  },
  {
    lesson: 12,
    question: {
      vi: 'Khi nào nên chọn Pydantic thay vì dataclass chuẩn của Python?',
      en: 'When should Pydantic be preferred over Python’s standard dataclass?',
    },
    choices: [
      {
        vi: 'Khi dữ liệu hoàn toàn do chính code nội bộ tạo ra và dùng',
        en: 'When data is created and consumed strictly by internal code',
      },
      {
        vi: 'Khi dữ liệu đi từ bên ngoài vào như người dùng, API, mô hình',
        en: 'When validating external input from users, APIs, or models',
      },
      {
        vi: 'Khi cần lưu mảng số nhiều chiều để nhân ma trận trên GPU',
        en: 'When storing numeric arrays for GPU matrix multiplication',
      },
    ],
    answer: 1,
    why: {
      vi: 'dataclass gọn nhẹ cho dữ liệu nội bộ, còn dữ liệu từ bên ngoài luôn cần Pydantic kiểm tra thật và báo rõ lỗi lúc chạy.',
      en: 'Dataclasses fit trusted internal data, whereas external input needs Pydantic for runtime validation and error reporting.',
    },
  },
  {
    lesson: 12,
    question: {
      vi: 'Sau khi Pydantic xác nhận dữ liệu mô hình trả về hợp lệ, giới hạn nào vẫn còn tồn tại?',
      en: 'Even after Pydantic validates a model’s output, what limitation remains?',
    },
    choices: [
      {
        vi: 'Pydantic không sinh được JSON Schema để dùng với FastAPI',
        en: 'Pydantic cannot export a JSON Schema for FastAPI routes',
      },
      {
        vi: 'Pydantic chỉ báo được lỗi đầu tiên rồi bỏ qua lỗi còn lại',
        en: 'Pydantic stops at the first error and hides the rest',
      },
      {
        vi: 'Đúng kiểu và đúng khuôn không bảo đảm giá trị đúng sự thật',
        en: 'Matching the schema ensures valid types, not factual truth',
      },
    ],
    answer: 2,
    why: {
      vi: 'Pydantic bảo đảm kiểu và ràng buộc như số dương, nhưng không thể tự kiểm chứng con số đó có đúng thực tế hay không.',
      en: 'Pydantic enforces structure and constraints like positive numbers, but cannot verify that extracted values are factually true.',
    },
  },

  // Lesson 13: Generator và with: làm dần, dọn sạch
  {
    lesson: 13,
    question: {
      vi: 'Điều gì xảy ra khi duyệt vòng lặp for lần thứ hai trên cùng một generator đã chạy hết?',
      en: 'What happens when looping a second time over an already exhausted generator?',
    },
    choices: [
      {
        vi: 'Generator tự quay lại từ đầu và phát lại đầy đủ mọi giá trị',
        en: 'The generator resets and replays every item from the start',
      },
      {
        vi: 'Vòng lặp sau không ra phần tử nào vì generator chạy một lượt',
        en: 'The second loop yields nothing because it is single-pass',
      },
      {
        vi: 'Python ném lỗi RuntimeError để báo generator đã đóng',
        en: 'Python raises RuntimeError to signal an exhausted stream',
      },
    ],
    answer: 1,
    why: {
      vi: 'Generator chỉ duyệt được đúng một lượt; nếu cần dùng lại dữ liệu nhiều lần thì phải lưu kết quả vào list.',
      en: 'Generators can only be consumed once; materialize items into a list if multiple passes are required.',
    },
  },
  {
    lesson: 13,
    question: {
      vi: 'Vì sao gọi một hàm chứa yield mà không lặp qua nó lại không kích hoạt cả dòng báo lỗi bên trong?',
      en: 'Why does calling a generator function without iterating never trigger internal errors?',
    },
    choices: [
      {
        vi: 'Thân hàm chưa chạy dòng nào cho tới khi lấy phần tử đầu',
        en: 'No body lines execute until the first element is pulled',
      },
      {
        vi: 'Từ khóa yield tự động bọc toàn bộ hàm trong khối try/except',
        en: 'The yield keyword wraps the function body in try/except',
      },
      {
        vi: 'Python bỏ qua mọi lỗi bên trong generator trừ ValueError',
        en: 'Python suppresses exceptions in generators except ValueError',
      },
    ],
    answer: 0,
    why: {
      vi: 'Gọi hàm generator chỉ trả về đối tượng generator chưa chạy; thân hàm chỉ thực thi khi bên ngoài bắt đầu lặp lấy giá trị.',
      en: 'Calling a generator function only creates the iterator; its body does not start running until iteration begins.',
    },
  },
  {
    lesson: 13,
    question: {
      vi: 'Trong @contextmanager tự viết, vì sao phần dọn dẹp sau yield cần đặt trong khối finally?',
      en: 'In a custom @contextmanager, why put cleanup after yield inside a finally block?',
    },
    choices: [
      {
        vi: 'Để phần dọn dẹp chỉ chạy khi khối with hoàn tất không có lỗi',
        en: 'So cleanup runs only when the with block succeeds cleanly',
      },
      {
        vi: 'Để cho phép từ khóa yield trả về nhiều giá trị liên tiếp',
        en: 'So yield can emit multiple values during the with block',
      },
      {
        vi: 'Để bảo đảm phần dọn dẹp luôn chạy dù khối with gặp ngoại lệ',
        en: 'To guarantee cleanup still runs if the with block errors',
      },
    ],
    answer: 2,
    why: {
      vi: 'Đặt mã dọn dẹp trong finally sau yield bảo đảm tài nguyên được đóng hoặc đồng hồ được dừng kể cả khi phát sinh lỗi.',
      en: 'Placing post-yield cleanup in finally ensures resources close or timers stop even when an exception interrupts the block.',
    },
  },

  // Lesson 14: Kiểm thử và ghi nhật ký
  {
    lesson: 14,
    question: {
      vi: 'Cách tốt nhất để viết unit test ổn định cho hàm xử lý gọi mô hình ngôn ngữ là gì?',
      en: 'What is the most reliable way to unit-test a function that calls an LLM?',
    },
    choices: [
      {
        vi: 'Gọi thẳng API thật trong từng test để kết quả giống thực tế',
        en: 'Call the live model API in every test for realistic replies',
      },
      {
        vi: 'Bỏ qua viết test vì câu trả lời mô hình mỗi lần mỗi khác',
        en: 'Skip unit tests since model outputs vary across every run',
      },
      {
        vi: 'Truyền hàm gọi mô hình vào làm tham số rồi thay bằng hàm giả',
        en: 'Pass the model caller as a parameter and inject a fake',
      },
    ],
    answer: 2,
    why: {
      vi: 'Thay lời gọi mạng bằng hàm giả giúp test chạy nhanh, không tốn tiền API và không bị trượt ngẫu nhiên do mạng.',
      en: 'Injecting a fake model caller keeps unit tests fast, deterministic, free of API cost, and immune to network flakiness.',
    },
  },
  {
    lesson: 14,
    question: {
      vi: 'Vì sao chép nguyên công thức của hàm cần kiểm vào trong câu lệnh assert là một test kém?',
      en: 'Why is copying the production formula into a test assertion a flawed test?',
    },
    choices: [
      {
        vi: 'pytest từ chối chạy các hàm test có lặp lại biểu thức toán',
        en: 'pytest rejects test functions that repeat math expressions',
      },
      {
        vi: 'Nếu công thức gốc bị sai, test lặp lại lỗi đó và vẫn báo đạt',
        en: 'If the formula has a bug, the test repeats it and passes',
      },
      {
        vi: 'Viết lại công thức làm thời gian chạy test tăng gấp đôi',
        en: 'Repeating the formula doubles the test suite execution time',
      },
    ],
    answer: 1,
    why: {
      vi: 'Test sao chép công thức của code sẽ cùng sai với code; cần so sánh với đáp án cụ thể đã tự tính trước.',
      en: 'Mirroring the implementation formula hides bugs because both fail together; assert against hand-verified expected values.',
    },
  },
  {
    lesson: 14,
    question: {
      vi: 'Dùng logging thay cho print mang lại lợi ích chính nào cho ứng dụng AI chạy thật?',
      en: 'What key advantage does logging have over print in production AI apps?',
    },
    choices: [
      {
        vi: 'Có mức độ log để ẩn hoặc bật chi tiết chỉ bằng một chỗ chỉnh',
        en: 'Log levels toggle debug output from a single setting',
      },
      {
        vi: 'logging tự động xóa bỏ mọi khóa API khỏi chuỗi trước khi in',
        en: 'logging automatically strips API keys from all messages',
      },
      {
        vi: 'logging gửi cảnh báo qua email ngay khi chương trình bị lỗi',
        en: 'logging emails alerts automatically on every warning line',
      },
    ],
    answer: 0,
    why: {
      vi: 'logging hỗ trợ các mức như DEBUG, INFO, WARNING nên dễ ẩn bớt chi tiết lúc chạy thật và bật lại nhanh khi soi lỗi.',
      en: 'logging provides severity levels like DEBUG, INFO, and WARNING so verbosity can be controlled in one configuration spot.',
    },
  },

  // Lesson 15: NumPy: tính trên cả mảng
  {
    lesson: 15,
    question: {
      vi: 'Cắt lát một mảng NumPy khác gì quan trọng so với cắt lát list thông thường?',
      en: 'How does slicing a NumPy array importantly differ from slicing a Python list?',
    },
    choices: [
      {
        vi: 'Lát cắt NumPy dùng chung bộ nhớ gốc, sửa nó sẽ sửa mảng gốc',
        en: 'A NumPy slice shares memory, so mutating it changes the base',
      },
      {
        vi: 'Cắt lát NumPy luôn tạo bản sao mới tốn gấp đôi bộ nhớ RAM',
        en: 'NumPy slicing always allocates a full copy in extra memory',
      },
      {
        vi: 'NumPy không cho dùng chỉ số âm khi cắt lát ở chiều cuối',
        en: 'NumPy forbids negative indices when slicing the last axis',
      },
    ],
    answer: 0,
    why: {
      vi: 'Cắt lát mảng NumPy trả về khung nhìn chung bộ nhớ chứ không sao chép như list; cần bản độc lập phải gọi .copy().',
      en: 'NumPy slices return views over the original buffer rather than copies; call .copy() whenever independent data is needed.',
    },
  },
  {
    lesson: 15,
    question: {
      vi: 'Trong NumPy, phép toán A * B khác gì so với phép toán A @ B?',
      en: 'In NumPy, how does A * B differ from A @ B?',
    },
    choices: [
      {
        vi: 'A * B là nhân ma trận, còn A @ B là lũy thừa từng phần tử',
        en: 'A * B multiplies matrices, while A @ B raises element powers',
      },
      {
        vi: 'Hai toán tử giống hệt nhau nhưng @ chỉ chạy được trên GPU',
        en: 'Both do identical math, except @ only runs on GPU arrays',
      },
      {
        vi: 'A * B nhân từng phần tử tương ứng, còn A @ B nhân ma trận',
        en: 'A * B multiplies element-wise, while A @ B does matrix math',
      },
    ],
    answer: 2,
    why: {
      vi: 'Trong NumPy, * thực hiện nhân từng phần tử theo vị trí, còn @ mới là phép nhân ma trận hoặc tích vô hướng.',
      en: 'NumPy uses * for element-wise multiplication and @ for matrix multiplication or vector dot products.',
    },
  },
  {
    lesson: 15,
    question: {
      vi: 'Vì sao cơ chế broadcasting của NumPy đôi khi tạo ra lỗi âm thầm khó phát hiện?',
      en: 'Why can NumPy broadcasting sometimes introduce silent, hard-to-spot bugs?',
    },
    choices: [
      {
        vi: 'Broadcasting đổi mọi số thực sang số nguyên để giảm RAM',
        en: 'Broadcasting casts float arrays to ints to save memory',
      },
      {
        vi: 'Mảng lệch ý định như (3,) + (3, 1) vẫn giãn thành (3, 3)',
        en: 'Mismatched shapes like (3,) + (3, 1) expand to (3, 3)',
      },
      {
        vi: 'Broadcasting tự cắt bỏ các hàng dư mà không báo cảnh báo',
        en: 'Broadcasting silently drops extra rows without warning',
      },
    ],
    answer: 1,
    why: {
      vi: 'Khi một chiều có cỡ 1, NumPy tự kéo giãn tạo ra mảng lớn hơn dự tính thay vì báo lỗi, nên cần kiểm tra shape kết quả.',
      en: 'Dimensions of size 1 stretch automatically instead of raising an error, so checking output shape catches unintended expansion.',
    },
  },

  // Lesson 16: Vector: đo hai câu giống nhau cỡ nào
  {
    lesson: 16,
    question: {
      vi: 'Vì sao khi đổi sang mô hình embedding khác phải tính lại vector cho toàn bộ kho tài liệu?',
      en: 'Why must the entire document corpus be re-embedded after changing embedding models?',
    },
    choices: [
      {
        vi: 'Mỗi mô hình lưu vector ở định dạng nén khác nhau trên ổ đĩa',
        en: 'Each model writes vectors in a different disk compression',
      },
      {
        vi: 'Hai mô hình dùng hai không gian vector khác nhau, khó so',
        en: 'Different models occupy incompatible vector spaces',
      },
      {
        vi: 'NumPy chỉ cho phép nhân ma trận với vector tạo cùng lúc',
        en: 'NumPy rejects dot products across vectors built separately',
      },
    ],
    answer: 1,
    why: {
      vi: 'Embedding của hai mô hình sống ở hai không gian tọa độ khác nhau, nên tính cosine giữa chúng hoàn toàn vô nghĩa.',
      en: 'Embeddings from different models live in unrelated coordinate spaces, making cross-model cosine scores meaningless.',
    },
  },
  {
    lesson: 16,
    question: {
      vi: 'Giảm tham số temperature trước khi tính softmax làm phân phối xác suất token thay đổi thế nào?',
      en: 'How does lowering temperature before softmax change token probabilities?',
    },
    choices: [
      {
        vi: 'Mọi token tiến gần xác suất bằng nhau để câu trả lời mở hơn',
        en: 'Probabilities flatten toward uniform for more varied replies',
      },
      {
        vi: 'Tổng xác suất các token giảm xuống dưới 1 để cắt ngắn câu',
        en: 'Total probabilities drop below 1 to shorten model outputs',
      },
      {
        vi: 'Xác suất dồn vào token điểm cao, khiến lựa chọn chắc tay hơn',
        en: 'Probability sharpens onto top tokens for steadier choices',
      },
    ],
    answer: 2,
    why: {
      vi: 'Chia logits cho temperature nhỏ phóng đại chênh lệch điểm, khiến softmax dồn xác suất vào phương án cao nhất.',
      en: 'Dividing logits by a smaller temperature widens gaps, making softmax concentrate probability on the top candidates.',
    },
  },
  {
    lesson: 16,
    question: {
      vi: 'Đưa mọi vector tài liệu và câu hỏi về độ dài 1 giúp tối ưu tìm kiếm cosine ra sao?',
      en: 'How does normalizing document and query vectors to unit length speed up cosine search?',
    },
    choices: [
      {
        vi: 'Điểm cosine quy về một phép tích vô hướng @ trên cả kho',
        en: 'Cosine similarity reduces to a single @ dot product',
      },
      {
        vi: 'Số chiều của mỗi vector tự động giảm một nửa để nhẹ hơn',
        en: 'Each vector’s dimension automatically shrinks by half',
      },
      {
        vi: 'Các câu trái nghĩa tự động có độ dài bằng 0 và bị loại bỏ',
        en: 'Opposite meanings shrink to length zero and drop out',
      },
    ],
    answer: 0,
    why: {
      vi: 'Khi độ dài các vector đều bằng 1, mẫu số trong công thức cosine bằng 1 nên chỉ cần một phép nhân ma trận @ cho cả kho.',
      en: 'With unit-length vectors the cosine denominator is 1, letting one matrix multiply @ score the entire corpus at once.',
    },
  },

  // Lesson 17: pandas: làm việc với bảng
  {
    lesson: 17,
    question: {
      vi: 'Vì sao lọc DataFrame bằng df[df.a > 1 and df.b < 5] lại báo lỗi trong pandas?',
      en: 'Why does filtering with df[df.a > 1 and df.b < 5] raise an error in pandas?',
    },
    choices: [
      {
        vi: 'pandas chỉ cho phép lọc tối đa một điều kiện trong mỗi bước',
        en: 'pandas only allows one filter condition per bracket call',
      },
      {
        vi: 'Dấu chấm df.a không dùng được trong phép so sánh lớn hơn',
        en: 'Dot access like df.a cannot be used in numeric comparisons',
      },
      {
        vi: 'Cột đúng/sai phải nối bằng & kèm ngoặc tròn thay cho and',
        en: 'Boolean columns require & with parentheses instead of and',
      },
    ],
    answer: 2,
    why: {
      vi: 'Toán tử and chỉ nhận một giá trị đúng/sai đơn lẻ; lọc trên cột pandas phải dùng & hoặc | và bọc từng vế trong ngoặc.',
      en: 'Python’s and expects a single boolean, whereas pandas Series filtering requires & or | with parentheses around each clause.',
    },
  },
  {
    lesson: 17,
    question: {
      vi: 'Vì sao nên kiểm tra số hàng len(df) trước và sau khi gọi merge() ghép hai bảng?',
      en: 'Why compare row counts with len(df) before and after calling merge()?',
    },
    choices: [
      {
        vi: 'Khóa trùng ở bảng bên phải làm số hàng phình ra âm thầm',
        en: 'Duplicate keys on the right table can silently inflate rows',
      },
      {
        vi: 'merge() mặc định tự xóa mọi hàng có ô trống ở bất kỳ cột nào',
        en: 'merge() automatically drops rows containing missing values',
      },
      {
        vi: 'merge() luôn giới hạn kết quả ở tối đa nghìn hàng đầu tiên',
        en: 'merge() truncates output to the first thousand rows',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nếu cột khóa của bảng ghép vào bị lặp, mỗi hàng bảng trái khớp nhiều lần làm tổng số hàng tăng vọt ngoài dự kiến.',
      en: 'Repeated keys in the right table match each left row multiple times, silently expanding the merged DataFrame.',
    },
  },
  {
    lesson: 17,
    question: {
      vi: 'Khi đánh giá nhật ký bot bằng pandas, vì sao nên dùng groupby kèm cả mean lẫn count?',
      en: 'When analyzing bot logs in pandas, why pair mean with count in groupby?',
    },
    choices: [
      {
        vi: 'Hàm agg() báo lỗi nếu chỉ truyền duy nhất một tên phép tính',
        en: 'agg() raises an error if only a single metric name is passed',
      },
      {
        vi: 'groupby lộ nhóm yếu bị che mất, count tránh mẫu quá ít',
        en: 'groupby exposes weak slices and count flags tiny groups',
      },
      {
        vi: 'count giúp sắp xếp thứ tự câu hỏi theo thời gian thực thi',
        en: 'count reorders the grouped rows by original request time',
      },
    ],
    answer: 1,
    why: {
      vi: 'Điểm trung bình chung hay che mất chủ đề yếu, còn cột count cho biết nhóm đó có đủ nhiều mẫu để kết luận hay chưa.',
      en: 'Overall averages hide underperforming slices, and count prevents over-interpreting scores from only a handful of rows.',
    },
  },

  // Lesson 18: Mô hình đầu tiên với scikit-learn
  {
    lesson: 18,
    question: {
      vi: 'Vì sao chuẩn hóa toàn bộ dữ liệu trước khi gọi train_test_split là lỗi data leakage?',
      en: 'Why is scaling the whole dataset before train_test_split considered data leakage?',
    },
    choices: [
      {
        vi: 'Thông tin tập chấm lọt vào lúc học khiến điểm đánh giá bị ảo',
        en: 'Test-set statistics leak into training and inflate scores',
      },
      {
        vi: 'train_test_split chỉ nhận dữ liệu thô chưa qua chuẩn hóa',
        en: 'train_test_split rejects numeric arrays that were scaled',
      },
      {
        vi: 'Chuẩn hóa trước khiến hàm chia mất tùy chọn stratify',
        en: 'Scaling early disables stratified splitting on target labels',
      },
    ],
    answer: 0,
    why: {
      vi: 'Tính trung bình và độ lệch trên cả tập chấm làm mô hình gián tiếp biết tập chấm; hãy chia trước và đặt mọi bước vào pipeline.',
      en: 'Computing scaling stats across the test split leaks test info into training; split first and fit steps inside a pipeline.',
    },
  },
  {
    lesson: 18,
    question: {
      vi: 'Trong 100 email chỉ có 5 thư lừa đảo, vì sao độ chính xác (accuracy) 95% vẫn có thể vô dụng?',
      en: 'With 5 scam emails out of 100, why can 95% accuracy still be useless?',
    },
    choices: [
      {
        vi: 'scikit-learn yêu cầu accuracy phải đạt 99% mới dùng được',
        en: 'scikit-learn requires at least 99% accuracy for text models',
      },
      {
        vi: 'Đoán không có thư lừa vẫn đạt 95% dù không bắt được thư nào',
        en: 'Always predicting normal gets 95% while catching zero scams',
      },
      {
        vi: 'Accuracy chỉ đúng khi số lớp phân loại lớn hơn hai',
        en: 'Accuracy only works cleanly on three or more target classes',
      },
    ],
    answer: 1,
    why: {
      vi: 'Với dữ liệu mất cân bằng, đoán tất cả là bình thường vẫn đạt accuracy cao, nên cần xem thêm precision và recall.',
      en: 'On imbalanced classes, predicting the majority class scores high accuracy with zero recall, so check precision and recall.',
    },
  },
  {
    lesson: 18,
    question: {
      vi: 'Điều gì xảy ra nếu chỉnh sửa mô hình nhiều lần chỉ dựa vào điểm trên tập test?',
      en: 'What happens if a model is tuned repeatedly based on test-set scores?',
    },
    choices: [
      {
        vi: 'Tập học sẽ tự bị ghi đè mất nhãn gốc sau vài lượt đánh giá',
        en: 'Training labels get overwritten after several runs',
      },
      {
        vi: 'Tốc độ huấn luyện chậm dần vì mô hình phải nạp thêm tập test',
        en: 'Training slows down as test rows merge into each epoch',
      },
      {
        vi: 'Tập test mất tính khách quan; nên chỉnh trên tập validation',
        en: 'The test set loses objectivity; tune on a validation split',
      },
    ],
    answer: 2,
    why: {
      vi: 'Liên tục tinh chỉnh theo điểm tập test khiến mô hình khớp dần vào tập đó; hãy dùng tập validation riêng để chỉnh.',
      en: 'Repeatedly choosing settings against the test set overfits it; keep a separate validation split for tuning.',
    },
  },

  // Lesson 19: PyTorch: mạng nơ-ron học như thế nào
  {
    lesson: 19,
    question: {
      vi: 'Trong vòng lặp huấn luyện PyTorch, chuyện gì xảy ra nếu quên gọi opt.zero_grad()?',
      en: 'In a PyTorch training loop, what goes wrong if opt.zero_grad() is omitted?',
    },
    choices: [
      {
        vi: 'Mọi tham số của mô hình bị đặt lại về 0 ở mỗi bước học',
        en: 'Every model weight gets reset back to zero on each step',
      },
      {
        vi: 'Gradient cộng dồn qua các bước trước khiến mô hình học loạn',
        en: 'Gradients accumulate across steps and corrupt weight updates',
      },
      {
        vi: 'Hàm loss.backward() báo lỗi và dừng ngay ở bước thứ hai',
        en: 'loss.backward() raises an error starting on the second step',
      },
    ],
    answer: 1,
    why: {
      vi: 'PyTorch mặc định cộng dồn gradient vào bộ đệm cũ, nên quên zero_grad() làm bước cập nhật đi lệch hướng.',
      en: 'PyTorch accumulates gradients by default, so skipping zero_grad() mixes stale gradients into later optimizer steps.',
    },
  },
  {
    lesson: 19,
    question: {
      vi: 'Vì sao khi suy luận (dùng mô hình đã học) cần kết hợp net.eval() và with torch.no_grad():?',
      en: 'Why combine net.eval() with torch.no_grad() during PyTorch inference?',
    },
    choices: [
      {
        vi: 'Đặt lớp như dropout sang chế độ chạy thật và tắt gradient',
        en: 'Switches layers like dropout to eval mode and saves memory',
      },
      {
        vi: 'Tự động chuyển mô hình cùng dữ liệu từ CPU sang card GPU',
        en: 'Automatically moves the model and inputs from CPU to GPU',
      },
      {
        vi: 'Bật lại vòng lặp học để mô hình cập nhật dữ liệu mới',
        en: 'Enables light weight updates whenever new inputs arrive',
      },
    ],
    answer: 0,
    why: {
      vi: 'net.eval() tắt hành vi chỉ dùng lúc học như dropout, còn torch.no_grad() bỏ qua lưu gradient để tiết kiệm bộ nhớ.',
      en: 'net.eval() disables training-only behaviors like dropout, while torch.no_grad() skips gradient tracking to save memory.',
    },
  },
  {
    lesson: 19,
    question: {
      vi: 'Điều kiện bắt buộc khi chuyển mạng PyTorch sang chạy trên GPU (cuda hoặc mps) là gì?',
      en: 'What requirement must hold when moving a PyTorch model to cuda or mps?',
    },
    choices: [
      {
        vi: 'Phải đổi mọi hàm kích hoạt ReLU sang sigmoid trước khi chạy',
        en: 'All ReLU activations must be swapped to sigmoid beforehand',
      },
      {
        vi: 'Chỉ cần chuyển mô hình sang GPU, còn tensor dữ liệu để ở CPU',
        en: 'Only the model needs moving; input tensors stay on CPU',
      },
      {
        vi: 'Cả mô hình và dữ liệu đầu vào phải nằm trên cùng thiết bị',
        en: 'Both the model and its input tensors must sit on one device',
      },
    ],
    answer: 2,
    why: {
      vi: 'PyTorch không tự nhân tensor nằm khác thiết bị; mô hình và tensor đầu vào đều phải gọi .to(device) về cùng một nơi.',
      en: 'PyTorch cannot mix tensors across devices, so both the network and input tensors must be moved to the same device.',
    },
  },

  // Lesson 20: Gọi mô hình ngôn ngữ bằng code
  {
    lesson: 20,
    question: {
      vi: 'Vì sao chi phí token mỗi lượt tăng dần khi cuộc trò chuyện với chatbot kéo dài?',
      en: 'Why does per-turn token usage grow as a multi-turn LLM chat gets longer?',
    },
    choices: [
      {
        vi: 'Hãng AI tự tăng đơn giá mỗi token sau năm lượt trò chuyện',
        en: 'Providers raise per-token pricing after five chat turns',
      },
      {
        vi: 'Tham số max_tokens tự động nhân đôi sau mỗi lượt gọi tiếp',
        en: 'max_tokens automatically doubles on every consecutive turn',
      },
      {
        vi: 'Mô hình không tự nhớ nên mỗi lượt phải gửi lại lịch sử cũ',
        en: 'Models are stateless, so past messages re-send each turn',
      },
    ],
    answer: 2,
    why: {
      vi: 'Mỗi lời gọi API độc lập và mô hình không giữ trí nhớ, nên lịch sử hội thoại phải gửi lại và ngày càng dài.',
      en: 'Each API call is stateless, so maintaining memory requires re-sending prior messages and growing input tokens.',
    },
  },
  {
    lesson: 20,
    question: {
      vi: 'Giá trị response.stop_reason bằng "max_tokens" cho biết điều gì về câu trả lời?',
      en: 'What does response.stop_reason == "max_tokens" indicate about a reply?',
    },
    choices: [
      {
        vi: 'Mô hình đã từ chối trả lời do câu hỏi vi phạm chính sách',
        en: 'The model refused to answer due to a safety policy check',
      },
      {
        vi: 'Câu trả lời bị cắt ngang giữa chừng vì chạm trần max_tokens',
        en: 'The reply was cut off mid-output at the max_tokens cap',
      },
      {
        vi: 'Mô hình đã kết thúc trọn vẹn lượt nói như bình thường',
        en: 'The model finished its response naturally at a clean stop',
      },
    ],
    answer: 1,
    why: {
      vi: 'end_turn mới là kết thúc trọn vẹn, refusal là từ chối, còn max_tokens báo câu trả lời bị cắt dở vì chạm giới hạn độ dài.',
      en: 'end_turn signals natural completion, whereas max_tokens warns that the answer was truncated at the length ceiling.',
    },
  },
  {
    lesson: 20,
    question: {
      vi: 'Streaming (hiện chữ dần dần) mang lại lợi ích chính nào cho trải nghiệm người dùng?',
      en: 'What is the main user-experience benefit of streaming an LLM response?',
    },
    choices: [
      {
        vi: 'Người dùng thấy chữ sớm thay vì nhìn màn hình trống chờ xong',
        en: 'Text appears immediately instead of staring at a blank wait',
      },
      {
        vi: 'Giảm một nửa tổng số token đầu ra nên tiết kiệm chi phí API',
        en: 'Cuts output token counts in half to lower API bills',
      },
      {
        vi: 'Giúp mô hình nhớ sẵn lịch sử chat mà không cần gửi messages',
        en: 'Lets the model remember chat history without messages',
      },
    ],
    answer: 0,
    why: {
      vi: 'Tổng thời gian sinh chữ gần như không đổi, nhưng streaming hiển thị từng đoạn ngay lập tức nên cảm giác nhanh hơn hẳn.',
      en: 'Total generation time stays similar, yet streaming displays early chunks right away so latency feels much lower.',
    },
  },

  // Lesson 21: Bắt mô hình trả lời đúng khuôn
  {
    lesson: 21,
    question: {
      vi: 'Khi thiết kế khuôn Pydantic để rút trích tài liệu, vì sao trường dễ thiếu nên khai báo str | None?',
      en: 'When designing a Pydantic extraction schema, why type optional fields as str | None?',
    },
    choices: [
      {
        vi: 'Nếu bắt buộc khi tài liệu không có, mô hình dễ bịa cho đủ',
        en: 'Requiring fields absent in text pushes models to fabricate',
      },
      {
        vi: 'API ép khuôn chỉ chấp nhận các trường có kiểu chứa None',
        en: 'Structured-output APIs reject any non-nullable string field',
      },
      {
        vi: 'Kiểu str | None giảm một nửa dung lượng JSON Schema gửi đi',
        en: 'Using str | None shrinks the generated JSON Schema by half',
      },
    ],
    answer: 0,
    why: {
      vi: 'Cho phép trường nhận None giúp mô hình báo trung thực khi tài liệu không ghi thông tin đó thay vì tự bịa ra.',
      en: 'Allowing None lets the model honestly report missing fields instead of inventing values to satisfy a required schema.',
    },
  },
  {
    lesson: 21,
    question: {
      vi: 'Khi rút trích hóa đơn bằng LLM, vì sao nên để Python cộng tổng tiền thay vì nhờ mô hình tính?',
      en: 'When extracting invoices with an LLM, why compute totals in Python instead of the model?',
    },
    choices: [
      {
        vi: 'Khuôn Pydantic không lưu được giá trị nguyên lớn hơn nghìn',
        en: 'Pydantic schemas cannot validate integers above one thousand',
      },
      {
        vi: 'Mô hình ngôn ngữ không thể đọc được các chữ số trong văn bản',
        en: 'Language models cannot read numeric digits from invoice text',
      },
      {
        vi: 'Mô hình dễ cộng nhầm số, còn Python làm phép cộng chính xác',
        en: 'LLMs can miscalculate sums, while Python arithmetic is exact',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nên để mô hình làm việc nó giỏi là đọc từng món, còn phép cộng tổng giao cho Python thực hiện để bảo đảm chính xác tuyệt đối.',
      en: 'Let the model extract line items and leave summation to Python, which computes arithmetic deterministically without errors.',
    },
  },
  {
    lesson: 21,
    question: {
      vi: 'Trong vòng tự kiểm tra và hỏi lại mô hình khi sai khuôn, vì sao nên gửi kèm thông báo lỗi Pydantic?',
      en: 'In a schema retry loop, why include the Pydantic error message when re-prompting?',
    },
    choices: [
      {
        vi: 'Để API tự động hoàn tiền token cho lần trả lời bị lỗi trước',
        en: 'So the API refunds tokens spent on the invalid first reply',
      },
      {
        vi: 'Nêu đúng trường sai giúp mô hình sửa trúng chỗ ở lượt sau',
        en: 'Pinpointing the invalid field lets the model fix it right',
      },
      {
        vi: 'Thông báo lỗi tự động bật chế độ ép khuôn ở phía máy chủ',
        en: 'Sending the error enables server-side structured output',
      },
    ],
    answer: 1,
    why: {
      vi: 'Đưa lại đúng vị trí và lý do lỗi từ ValidationError giúp mô hình biết chính xác trường nào cần chỉnh thay vì đoán mò.',
      en: 'Feeding back the exact ValidationError location and message directs the model to repair the specific broken field.',
    },
  },

  // Lesson 22: async: gọi nhiều việc cùng lúc
  {
    lesson: 22,
    question: {
      vi: 'Vì sao nên kết hợp asyncio.Semaphore khi dùng asyncio.gather gọi mô hình cho hàng trăm tài liệu?',
      en: 'Why pair asyncio.Semaphore with asyncio.gather when calling an LLM on hundreds of docs?',
    },
    choices: [
      {
        vi: 'Semaphore sắp xếp lại kết quả theo đúng thứ tự ban đầu',
        en: 'Semaphore sorts results back into the original input order',
      },
      {
        vi: 'Giới hạn số yêu cầu song song để tránh vượt mức gọi của hãng',
        en: 'Caps concurrent requests to stay within provider rate limits',
      },
      {
        vi: 'Semaphore tự động đổi hàm đồng bộ sang hàm bất đồng bộ',
        en: 'Semaphore converts blocking sync functions into coroutines',
      },
    ],
    answer: 1,
    why: {
      vi: 'Gửi dồn hàng trăm yêu cầu một lúc dễ bị hãng chặn do quá tốc độ; Semaphore giữ số lượt chạy song song trong ngưỡng an toàn.',
      en: 'Firing hundreds of calls at once triggers API rate limits; a Semaphore bounds concurrency to a safe ceiling.',
    },
  },
  {
    lesson: 22,
    question: {
      vi: 'Điều gì xảy ra nếu một tác vụ gặp lỗi trong asyncio.gather mà không đặt return_exceptions=True?',
      en: 'What happens if one task fails in asyncio.gather without return_exceptions=True?',
    },
    choices: [
      {
        vi: 'gather tự động thử lại tác vụ lỗi đó tối đa ba lần liên tiếp',
        en: 'gather automatically retries the failing task three times',
      },
      {
        vi: 'Tác vụ lỗi biến thành None, còn các việc khác giữ nguyên',
        en: 'The failed slot becomes None while other results stay intact',
      },
      {
        vi: 'gather ném lỗi ra ngoài và làm mất kết quả các tác vụ khác',
        en: 'gather raises that error and drops all other task results',
      },
    ],
    answer: 2,
    why: {
      vi: 'Mặc định một ngoại lệ làm cả lệnh gather ném lỗi; đặt return_exceptions=True trả lỗi như một phần tử để giữ các kết quả đạt.',
      en: 'By default one exception aborts gather’s return value; return_exceptions=True returns exceptions inline so successes survive.',
    },
  },
  {
    lesson: 22,
    question: {
      vi: 'Vì sao async/await không làm nhanh hơn các tác vụ nặng về tính toán CPU như huấn luyện mô hình?',
      en: 'Why does async/await not speed up CPU-heavy tasks like model training?',
    },
    choices: [
      {
        vi: 'async chỉ tận dụng thời gian chờ I/O, không tăng tốc CPU',
        en: 'async overlaps I/O wait time, not continuous CPU computation',
      },
      {
        vi: 'Python khóa hoàn toàn thư viện NumPy và PyTorch trong async',
        en: 'Python blocks NumPy and PyTorch from running in async defs',
      },
      {
        vi: 'Từ khóa await luôn chạy tuần tự từng dòng khi xử lý mảng số',
        en: 'The await keyword forces sequential runs on numeric arrays',
      },
    ],
    answer: 0,
    why: {
      vi: 'async phát huy sức mạnh khi chương trình chờ mạng hay file; việc tính CPU liên tục cần vector hóa hoặc multiprocessing.',
      en: 'async accelerates I/O-bound waiting on networks or files, whereas CPU-bound math needs vectorization or multiprocessing.',
    },
  },

  // Lesson 23: RAG: cho mô hình đọc tài liệu của bạn
  {
    lesson: 23,
    question: {
      vi: 'Khi hệ thống RAG trả lời sai, bước chẩn đoán đầu tiên nên tách thành hai câu hỏi nào?',
      en: 'When a RAG system answers wrongly, what two-step diagnostic split comes first?',
    },
    choices: [
      {
        vi: 'Tách giữa độ dài câu hỏi và định dạng file markdown đầu vào',
        en: 'Separate question length from the input markdown file format',
      },
      {
        vi: 'Tách giữa temperature và giới hạn số lượt thử lại của API',
        en: 'Separate temperature settings from API retry count limits',
      },
      {
        vi: 'Xem khâu tìm có ra đúng đoạn không rồi mới xét khâu trả lời',
        en: 'Check if retrieval found the right chunk before generation',
      },
    ],
    answer: 2,
    why: {
      vi: 'Phần lớn lỗi RAG nằm ở khâu tìm kiếm; tách riêng khâu tìm đoạn và khâu sinh câu trả lời giúp sửa đúng nguyên nhân gốc.',
      en: 'Most RAG failures stem from retrieval, so checking whether the right chunk was fetched isolates retrieval vs prompt issues.',
    },
  },
  {
    lesson: 23,
    question: {
      vi: 'Vì sao khi cắt tài liệu thành các đoạn (chunk) cho RAG thường để hai đoạn liền nhau gối lên nhau (overlap)?',
      en: 'Why do RAG chunkers usually add overlap between adjacent text chunks?',
    },
    choices: [
      {
        vi: 'Giữ nguyên ngữ cảnh cho câu nằm ngay ranh giới chỗ cắt',
        en: 'Preserves context for sentences across a split boundary',
      },
      {
        vi: 'Giúp giảm dung lượng lưu trữ vector xuống thấp hơn bản gốc',
        en: 'Shrinks the total vector storage needed below original size',
      },
      {
        vi: 'Tránh việc mô hình trích dẫn trùng tên một file tài liệu',
        en: 'Prevents the model from citing the same filename twice',
      },
    ],
    answer: 0,
    why: {
      vi: 'Phần gối đầu ngăn thông tin ở ranh giới bị cắt đôi mất nghĩa, giúp bước tìm kiếm vẫn bắt trọn ý quan trọng.',
      en: 'Overlapping boundaries keep sentences split across edges intact so relevant context is not lost at chunk seams.',
    },
  },
  {
    lesson: 23,
    question: {
      vi: 'Vì sao chọn số đoạn tìm kiếm k thật lớn cho chắc thường phản tác dụng trong RAG?',
      en: 'Why is picking a very large retrieval k usually counterproductive in RAG?',
    },
    choices: [
      {
        vi: 'Hàm argsort() không chạy được nếu k lớn hơn năm đoạn văn',
        en: 'argsort() fails when asked to select more than five chunks',
      },
      {
        vi: 'Đoạn thừa làm loãng ngữ cảnh câu trả lời và tốn thêm tiền',
        en: 'Irrelevant chunks dilute prompt context and raise costs',
      },
      {
        vi: 'Mô hình sẽ tự động bỏ qua mọi đoạn đứng sau vị trí thứ ba',
        en: 'Models automatically ignore every chunk after the third one',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nhồi quá nhiều đoạn ít liên quan vừa đẩy chi phí token lên cao vừa làm loãng thông tin đúng khiến mô hình dễ trả lời lạc.',
      en: 'Stuffing extra low-relevance chunks inflates token spend and dilutes the signal needed for an accurate answer.',
    },
  },

  // Lesson 24: Tool và agent: cho mô hình tay chân
  {
    lesson: 24,
    question: {
      vi: 'Trong vòng lặp gọi công cụ (tool use), bên nào trực tiếp thực thi hàm tra cứu dữ liệu?',
      en: 'In a tool-calling loop, which side actually executes the lookup function?',
    },
    choices: [
      {
        vi: 'Code ứng dụng chạy hàm rồi gửi tool_result kèm tool_use_id',
        en: 'Application code runs the handler and returns tool_result',
      },
      {
        vi: 'Máy chủ mô hình tự chạy hàm Python rồi trả kết quả cuối',
        en: 'The model server runs the Python function and returns text',
      },
      {
        vi: 'Trình duyệt người dùng tự gọi công cụ từ chuỗi description',
        en: 'The user browser executes tools directly from descriptions',
      },
    ],
    answer: 0,
    why: {
      vi: 'Mô hình chỉ sinh ra chữ đề nghị tên công cụ và tham số; chính code của ứng dụng thực thi hàm rồi trả kết quả lại cho nó.',
      en: 'The LLM only proposes tool calls; application code runs the handler and returns tool_result matched by tool_use_id.',
    },
  },
  {
    lesson: 24,
    question: {
      vi: 'Khi nào nên viết luồng code cố định kèm gọi mô hình thay vì dùng vòng lặp agent tự do?',
      en: 'When is a fixed-step workflow preferable to an autonomous agent loop?',
    },
    choices: [
      {
        vi: 'Khi số bước cần làm không thể biết trước như gỡ lỗi dự án lạ',
        en: 'When the number of steps is unknown upfront, like debugging',
      },
      {
        vi: 'Khi đã vẽ rõ được các bước cố định, giúp rẻ và dễ đoán hơn',
        en: 'When steps are known upfront, keeping runs cheap and steady',
      },
      {
        vi: 'Khi ứng dụng không có quyền định nghĩa hàm Python nào cả',
        en: 'When the application cannot define local Python functions',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nếu quy trình có các bước định sẵn, code thường gọi mô hình đúng chỗ sẽ ít tốn token và dễ kiểm soát hơn agent.',
      en: 'For predictable workflows, plain code calling the model at fixed steps costs less and behaves more reliably than an agent.',
    },
  },
  {
    lesson: 24,
    question: {
      vi: 'Loại công cụ nào của agent bắt buộc phải có người xác nhận trước khi thực thi?',
      en: 'Which kind of agent tool requires explicit human approval before running?',
    },
    choices: [
      {
        vi: 'Công cụ chỉ đọc dữ liệu như tra giá bán hay xem lịch nghỉ',
        en: 'Read-only tools like checking prices or reading leave policy',
      },
      {
        vi: 'Các hàm tính toán số học thuần túy không chạm tới mạng ngoài',
        en: 'Pure math helpers that never touch external network calls',
      },
      {
        vi: 'Hành động khó đảo ngược như gửi, xóa dữ liệu hoặc trả tiền',
        en: 'Irreversible actions like sending, deleting, or paying',
      },
    ],
    answer: 2,
    why: {
      vi: 'Công cụ chỉ đọc có thể chạy tự động, còn thao tác gửi, xóa hoặc thanh toán gây hậu quả khó hoàn tác nên cần người duyệt.',
      en: 'Read-only tools can run freely, but irreversible actions like sending, deleting, or paying need human confirmation.',
    },
  },

  // Lesson 25: FastAPI: đưa ứng dụng cho người khác dùng
  {
    lesson: 25,
    question: {
      vi: 'Điều gì xảy ra nếu một route async def trong FastAPI lại gọi hàm đồng bộ gây chặn ở bên trong?',
      en: 'What happens if a FastAPI async def endpoint calls a blocking sync function inside?',
    },
    choices: [
      {
        vi: 'FastAPI tự chuyển hàm chặn đó sang chạy ở một máy chủ khác',
        en: 'FastAPI automatically offloads that call to another server',
      },
      {
        vi: 'Cả máy chủ bị đứng lại chờ, không phục vụ được yêu cầu khác',
        en: 'The server stalls and cannot serve other requests until done',
      },
      {
        vi: 'FastAPI lập tức trả mã lỗi 422 về cho trình duyệt người gọi',
        en: 'FastAPI immediately returns a 422 error to the caller',
      },
    ],
    answer: 1,
    why: {
      vi: 'Hàm chặn trong async def khóa luôn vòng lặp sự kiện; nếu dùng thư viện đồng bộ hãy khai báo def thường để chạy luồng riêng.',
      en: 'Blocking calls inside async def freeze the event loop; use plain def for sync libraries so FastAPI runs them in threads.',
    },
  },
  {
    lesson: 25,
    question: {
      vi: 'Vì sao không nên nạp mô hình học máy bên trong hàm xử lý của mỗi yêu cầu FastAPI?',
      en: 'Why avoid loading an ML model inside a FastAPI request handler?',
    },
    choices: [
      {
        vi: 'Nạp lại mỗi lần gọi gây chậm lớn; nên nạp một lần lúc đầu',
        en: 'Reloading per request adds latency; load once at startup',
      },
      {
        vi: 'FastAPI cấm đọc file từ ổ đĩa bên trong các route POST',
        en: 'FastAPI forbids reading disk files inside POST handlers',
      },
      {
        vi: 'TestClient không gọi được route nếu có sẵn biến mô hình',
        en: 'TestClient cannot invoke routes that reference model objects',
      },
    ],
    answer: 0,
    why: {
      vi: 'Khởi tạo mô hình tốn thời gian và bộ nhớ; nạp một lần khi khởi động ứng dụng rồi tái sử dụng giúp API phản hồi nhanh.',
      en: 'Loading a model is expensive, so loading it once at startup and reusing it across requests keeps latency low.',
    },
  },
  {
    lesson: 25,
    question: {
      vi: 'Vì sao API không nên trả nguyên thông báo lỗi nội bộ chi tiết về cho người dùng cuối?',
      en: 'Why should an API avoid returning raw internal error messages to end users?',
    },
    choices: [
      {
        vi: 'Chuỗi lỗi dài quá 500 ký tự sẽ làm FastAPI sập tiến trình',
        en: 'Error text over 500 characters crashes the FastAPI process',
      },
      {
        vi: 'Trình duyệt không hiển thị JSON trả về kèm mã trạng thái 500',
        en: 'Browsers cannot parse JSON payloads with status code 500',
      },
      {
        vi: 'Có thể lộ đường dẫn hoặc câu truy vấn; chỉ nên ghi nhật ký',
        en: 'It can leak paths or queries; log details and return generic',
      },
    ],
    answer: 2,
    why: {
      vi: 'Thông báo lỗi thô có thể tiết lộ cấu trúc máy chủ hay truy vấn nội bộ; hãy ghi chi tiết vào log và trả thông điệp chung.',
      en: 'Raw errors can expose internal file paths or database queries, so log full details privately and send a generic reply.',
    },
  },

  // Lesson 26: Đo chất lượng và dự án tốt nghiệp
  {
    lesson: 26,
    question: {
      vi: 'Trong ba cách chấm điểm eval (code, mô hình khác, người), cách nào nên ưu tiên dùng trước khi có thể?',
      en: 'Among code, LLM-judge, and human eval grading, which should be prioritized first?',
    },
    choices: [
      {
        vi: 'Chấm bằng người cho mọi câu vì đây là cách nhanh và rẻ nhất',
        en: 'Human grading on every case since it is fastest and cheapest',
      },
      {
        vi: 'Chấm bằng mô hình lớn ngay cả khi chỉ kiểm tra đúng khuôn',
        en: 'An LLM judge even when only verifying a fixed JSON format',
      },
      {
        vi: 'Chấm bằng code vì rẻ, nhanh và cho kết quả chắc chắn nhất',
        en: 'Code-based checks because they are cheap, fast, and exact',
      },
    ],
    answer: 2,
    why: {
      vi: 'Những tiêu chí kiểm tra được bằng code như đúng số, đúng khuôn hay có nguồn luôn rẻ và ổn định nhất nên ưu tiên trước.',
      en: 'Deterministic code checks for numbers, schemas, and citations are the cheapest and most reliable, so apply them first.',
    },
  },
  {
    lesson: 26,
    question: {
      vi: 'Điều gì nguy hiểm nếu liên tục chỉnh bot cho tới khi trả lời đúng 100% một bộ đề eval duy nhất?',
      en: 'What is the risk of tuning a bot until it scores 100% on a single eval set?',
    },
    choices: [
      {
        vi: 'Bot sẽ tăng tốc phản hồi quá nhanh làm lỗi giới hạn API',
        en: 'The bot responds too quickly and triggers API rate limits',
      },
      {
        vi: 'Bot dễ học tủ bộ đề đó; cần giữ riêng tập câu hỏi không xem',
        en: 'The bot overfits that set; keep a held-out set unseen',
      },
      {
        vi: 'evaluate() chỉ chấp nhận điểm dưới 95% để tránh lỗi chia 0',
        en: 'evaluate() requires scores under 95% to avoid divide-by-0',
      },
    ],
    answer: 1,
    why: {
      vi: 'Tối ưu quá sát một bộ câu hỏi tạo ra hiệu ứng học tủ; giữ một phần đề tách biệt mới đo được chất lượng ngoài đời thật.',
      en: 'Optimizing directly on one eval set causes memorization; holding out unseen cases tests true generalization.',
    },
  },
  {
    lesson: 26,
    question: {
      vi: 'Ngoài độ đúng của câu trả lời, ứng dụng AI chạy thật cần đo thêm hai chỉ số vận hành nào?',
      en: 'Beyond answer accuracy, what two operational metrics should a production AI eval track?',
    },
    choices: [
      {
        vi: 'Thời gian phản hồi và chi phí tiền cho mỗi câu hỏi',
        en: 'Response latency and dollar cost per user query',
      },
      {
        vi: 'Số dòng comment trong code và số file trong thư mục tests',
        en: 'Total comment lines in code and test file counts',
      },
      {
        vi: 'Phiên bản hệ điều hành và độ phân giải màn hình người dùng',
        en: 'Operating system version and user screen resolution',
      },
    ],
    answer: 0,
    why: {
      vi: 'Một bản nâng cấp trả lời hay hơn nhưng quá chậm hoặc quá đắt vẫn khó dùng thật, nên phải đo cả độ trễ và chi phí mỗi câu.',
      en: 'A smarter bot that is too slow or too costly cannot ship, so evals should track latency and per-query cost alongside quality.',
    },
  },
]
