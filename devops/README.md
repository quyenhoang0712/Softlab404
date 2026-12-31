# DevOps

Chạy softlab ở máy và đưa nó lên mạng.

| Ở đâu | Là gì |
| --- | --- |
| [`DEPLOYMENT.md`](DEPLOYMENT.md) | Hướng dẫn triển khai lên Vercel và Supabase |
| `scripts/dev.mjs` | `npm run dev`: bật PostgreSQL, API và web cùng lúc |
| `scripts/provision-admin.mjs` | `npm run admin:provision`: tạo tài khoản admin |
| [`/vercel.json`](../vercel.json) | Cách Vercel đóng gói web, địa chỉ và header bảo mật |
| [`/.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Các bước GitHub kiểm tra mỗi lần đẩy code |
| [`/.env.example`](../.env.example) | Mẫu các biến bí mật. Bản thật không bao giờ đưa lên git |

## Code lên web như thế nào

Đẩy lên `main` → GitHub chạy kiểm tra → Vercel đóng gói và cập nhật https://softlab404.vercel.app.

Hai việc này chạy song song: Vercel không đợi GitHub kiểm tra xong. Vì vậy hãy chạy test ở máy trước khi đẩy.
