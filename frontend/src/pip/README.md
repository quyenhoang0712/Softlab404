# PIP

PIP là robot nhỏ của softlab: biết đi lại, nói chuyện, có cảm xúc, nhớ bạn, dạy bạn dùng Terminal và chơi oẳn tù tì. Tất cả chạy trong trình duyệt.

## Trong này có gì

| Thư mục | Là gì |
| --- | --- |
| `index.ts`, `PipContext.tsx`, `provider/` | Điểm vào: bọc app trong `<PipProvider>`, lấy PIP bằng `usePip()` |
| `autonomy/`, `feelings/`, `bond/`, `diary/` | Tính cách: tự quyết định, cảm xúc, tình bạn, nhật ký |
| `ml/`, `tutor/`, `library/` | Phần học: đoán lệnh, hiểu câu hỏi, trả lời từ sách, nhớ những câu bạn chỉ cho nó |
| `tutor/followUp.ts` | Hiểu câu nối tiếp (“bài sau đi”, “rõ hơn được không”, “ừ”) theo điều vừa nói. Cuộc trò chuyện được nhớ ở `app/pipChat.ts`, 45 phút, không lưu lại |
| `notes/` | Trả lời từ sổ học của chính bạn: hôm qua học gì, còn việc gì, đã ghi gì về một chủ đề |
| `quiz/`, `diary/week.ts` | Ôn bài với PIP và tổng kết tuần: bộ câu hỏi nạp theo yêu cầu từ 3 cuốn sách, thẻ lật từ sổ học, lịch ôn giãn cách trong trình duyệt |
| `commands/` | Các lệnh `pip …` |
| `body/` | Thân 3D: dáng đi, động tác, đế sạc |
| `svg/`, `animation/`, `spatial/`, `PipCompanion.tsx` | PIP bản vẽ 2D trên Terminal |
| `ui/`, `app/` | Bong bóng thoại, app trong MacBook |
| `ui/pipVoice.ts`, `body/buddySounds.ts` | Tiếng tổng hợp của PIP (nói, bước chân, nhảy, đáp, 18 động tác, cử chỉ, ngã, gạt đồ, chọc, ngáp, thức dậy), đổi giọng theo cảm xúc và tự nhỏ đi khi có nhạc |
| `hands/`, `game/` | Luật hai trò oẳn tù tì và “PIP bảo”, đọc bàn tay, popup game |
| `game/level.ts`, `game/LevelPick.tsx` | Ba mức Dễ, Vừa, Khó của cả ba trò. Mỗi trò nhớ mức và kỷ lục riêng; PIP gợi ý đổi mức sau hai ván thắng hoặc thua liền, không tự đổi |
| `room/` | Cách PIP cư xử trong phòng: giới thiệu đồ vật, nghịch phá, rủ chơi |
| `room/seekGame.ts`, `room/seek.ts`, `ui/PipSeekHud.tsx` | Trò trốn tìm trong phòng 3D (luật, cầu nối, giao diện). PIP núp sau đồ vật nhưng luôn ló ra một phần; chỗ núp ở `src/room3d/lab/seekHideouts.ts` |
| `room/studySession.ts`, `room/studyEnd.ts` | Buổi học chung: bấm giờ, hết giờ thì hỏi 3 câu về đúng bài vừa đọc |
| `room/invite.ts`, `room/reviewInvite.ts` | PIP rủ mở MacBook, rủ chơi, rủ ôn bài tới hẹn (mỗi ngày một lần) và kể lại tuần học |
| `room/peek.ts`, `ui/PipPeek.tsx` | PIP ló đầu từ mép trên màn hình, kể cả khi đang mở sách: hỏi bài lúc hết giờ, nhắc điện thoại |
| `room/phoneLines.ts` | Lời PIP nhắc bỏ điện thoại xuống lúc đang học. Phần nhìn qua camera nằm ở `src/room3d/camera/phone*.ts` |
| **`host/`** | **Cửa duy nhất nối PIP với softlab** |

Ba file model (`tutor/intentModel.json`, `tutor/followModel.json`, `feelings/model.json`) được huấn luyện ở [`pip-ml/`](../../../pip-ml/README.md).

## Tách PIP ra dự án riêng

Code của PIP không gọi thẳng ra ngoài thư mục này, trừ `host/`. Vì vậy:

1. Chép cả thư mục `src/pip/` sang dự án mới. Cài `react`, `react-dom`, `three`, `lucide-react`.
2. Viết lại các file trong `host/`, giữ nguyên tên được export:

   | File | PIP cần gì |
   | --- | --- |
   | `host/index.ts` | Ngôn ngữ (`useI18n`), danh sách lệnh, phòng, đồ vật và sách, kênh sự kiện, giờ trong ngày |
   | `host/books.ts` | Cách đọc nội dung sách |
   | `host/notes.ts` | Cách đọc sổ học của người dùng (chỉ đọc, trong trình duyệt) |
   | `host/scene.ts` | Kích thước phòng và bản đồ chỗ PIP đi được. Chỉ cần nếu dùng thân 3D |
   | `host/room.ts` | Camera, khung popup. Chỉ cần nếu dùng app và game |

3. Khai báo các biến CSS mà PIP dùng (`--font-mono`, `--text-primary`, `--popup-tile`…). Giá trị hiện tại nằm ở đầu `src/web/styles/base.css` và `src/room3d/styles/popups.css`.
4. Nếu giữ sách, chép thêm `src/shared/content/` và sửa đường dẫn trong `library/booksData.ts`.
5. Chép các test `tests/pip*.test.mjs`. Một số test dựng cả phòng của softlab, nên cần sửa theo dự án mới.

Chỉ muốn PIP 2D trên Terminal? Bỏ được `app/`, `game/`, `ui/PipStage.tsx`, `host/scene.ts`, và `body/` trừ hai file `buddyMoves.ts` và `buddyFeelings.ts` (phần suy nghĩ của PIP cũng dùng chúng).
