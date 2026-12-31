# PIP ML

Nơi huấn luyện hai model của PIP. Python chỉ chạy ở đây; web chỉ nhận về hai file JSON đã huấn luyện xong.

| Thư mục | Model dùng để | Loại model | File trên web |
| --- | --- | --- | --- |
| [`tutor/`](tutor/MODEL_CARD.md) | Hiểu bạn đang hỏi gì (tiếng Việt và tiếng Anh) rồi gợi ý lệnh | Hồi quy logistic trên TF-IDF | `frontend/src/pip/tutor/intentModel.json` |
| [`emotion/`](emotion/MODEL_CARD.md) | Quyết định PIP đang vui, buồn, dỗi… | Mạng hồi quy GRU, 32 ô nhớ | `frontend/src/pip/feelings/model.json` |

PIP còn hai phần tự học ngay trong trình duyệt nên không nằm ở đây: đoán lệnh tiếp theo (`frontend/src/pip/ml/`) và theo dõi bạn đã thạo lệnh nào (`frontend/src/pip/tutor/knowledgeTracing.ts`).

## Huấn luyện lại

```sh
bash pip-ml/tutor/run_pipeline.sh    # tự cài thư viện, huấn luyện, ghi thẳng vào web rồi chạy test
bash pip-ml/emotion/retrain.sh       # khoảng 16 phút trên MacBook M1, cần numpy và torch; kết quả ở pip-ml/emotion/out/
```

Vừa thêm lệnh cho Terminal? Chạy `npm run ml:drift --prefix frontend` để xem PIP còn thiếu lệnh nào.

Mỗi thư mục có `MODEL_CARD.md` (kết quả, giới hạn) và `DATASET_CARD.md` (dữ liệu từ đâu ra).
