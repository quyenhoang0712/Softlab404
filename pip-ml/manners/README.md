# Lọc lời xấu trong sổ lưu bút

Sổ lưu bút chỉ để ký cho vui: chữ viết ở lại trong trình duyệt của khách và mất khi tải lại trang. PIP vẫn đọc từng câu trước khi cho ký. `frontend/src/room3d/lab/notebook/manners/judge.ts` chấm điểm theo hai cách rồi cộng lại:

- **Danh sách**: từ chửi, lời xúc phạm, câu đòi nợ, thành ngữ dùng để mỉa. Hiểu cả chữ không dấu, viết tách, kéo dài, thay bằng số hay che dấu sao.
- **Model nhỏ** ở đây: nghe ra câu móc mỉa và nhắc nợ bóng gió mà không danh sách nào có.

Câu đủ điểm thì PIP mắng và sổ tự đóng. Chỉ khi danh sách bắt được lỗi rõ ràng thì sổ mới khoá luôn tới khi tải lại trang; một mình model không bao giờ khoá sổ, vì nó có lúc nghe nhầm.

## Kết quả

Đề thi 200 câu viết mới, chấm đúng một lần trước khi sửa gì:

| Loại câu | Bị trả lại |
| --- | ---: |
| Chửi, xúc phạm | 20/20 |
| Đòi nợ, kể cả bóng gió | 19/20 |
| Móc mỉa không có từ xấu | 26/50 |
| Câu tử tế (bị từ chối oan) | 5/110 |

Mỉa mai khéo thì máy còn lọt khoảng một nửa. Sau khi chấm, đề thi này được đưa vào dữ liệu học, nên lần đo sau phải viết đề khác.

## Huấn luyện lại

```sh
node pip-ml/manners/train.mjs   # vài giây, ghi thẳng vào frontend/src/room3d/lab/notebook/manners/model.ts
cd frontend && node --test tests/guest-manners.test.mjs
```

`data.tsv` có một câu mỗi dòng: `OK` hoặc `BAD`, dấu tab, rồi câu. Gặp câu bị chấm sai thì thêm vào đó và chạy lại.

## Dữ liệu

Khoảng 5100 câu do máy viết (Gemini và một ít do Claude), không lấy từ khách nào của web. Giọng ba miền, có dấu và không dấu, thêm phần tiếng Anh.
