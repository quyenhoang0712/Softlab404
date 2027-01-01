# PIP ML

Nơi huấn luyện bốn model của PIP. Web chỉ nhận về kết quả đã huấn luyện xong.

| Thư mục | Model dùng để | Loại model | File nhận kết quả |
| --- | --- | --- | --- |
| [`tutor/`](tutor/MODEL_CARD.md) | Hiểu bạn đang hỏi gì (tiếng Việt và tiếng Anh) rồi gợi ý lệnh | Hồi quy logistic trên TF-IDF | `frontend/src/pip/tutor/intentModel.json` |
| [`tutor/follow_ups/`](tutor/MODEL_CARD.md) | Hiểu câu nối tiếp như “bài sau đi”, “rõ hơn được không” | Hồi quy logistic trên TF-IDF | `frontend/src/pip/tutor/followModel.json` |
| [`emotion/`](emotion/MODEL_CARD.md) | Quyết định PIP đang vui, buồn, dỗi… | Mạng hồi quy GRU, 32 ô nhớ | `frontend/src/pip/feelings/model.json` |
| [`manners/`](manners/README.md) | Nghe ra câu móc mỉa, đòi nợ bóng gió trong sổ lưu bút | Hồi quy logistic trên cụm từ | `frontend/src/room3d/lab/notebook/manners/model.ts` |

PIP còn ba phần tự học ngay trong trình duyệt nên không nằm ở đây: đoán lệnh tiếp theo (`frontend/src/pip/ml/`), theo dõi bạn đã thạo lệnh nào (`frontend/src/pip/tutor/knowledgeTracing.ts`) và nhớ những câu bạn chỉ cho nó (`frontend/src/pip/tutor/taughtQuestions.ts`).

## Huấn luyện lại

Model câu nối tiếp học cả câu trong `tutor/everyday/train.txt`, nên sửa file đó thì huấn luyện lại cả hai (`run_pipeline.sh` làm sẵn).

```sh
bash pip-ml/tutor/run_pipeline.sh    # tự cài thư viện, huấn luyện, ghi thẳng vào web rồi chạy test
bash pip-ml/emotion/retrain.sh       # khoảng 16 phút trên MacBook M1, cần numpy và torch; kết quả ở pip-ml/emotion/out/
node pip-ml/manners/train.mjs        # vài giây, không cần cài gì; sau đó chạy test của frontend
```

Vừa thêm lệnh cho Terminal? Chạy `npm run ml:drift --prefix frontend` để xem PIP còn thiếu lệnh nào.

`tutor/` và `emotion/` có `MODEL_CARD.md` (kết quả, giới hạn) và `DATASET_CARD.md` (dữ liệu từ đâu ra); `manners/` gói gọn trong một README.
