---
title: "async: gọi nhiều việc cùng lúc"
---
Tóm tắt 100 tài liệu, mỗi cái chờ mô hình 3 giây: làm lần lượt mất 5 phút, trong khi máy bạn gần như chỉ ngồi chờ. Quán cà phê không pha xong ly này mới nhận khách kế; code cũng nên vậy.

## async và await

```python
import asyncio, time

async def ask(name, seconds):
    await asyncio.sleep(seconds)   # giả vờ chờ mạng
    return f"{name} xong"

async def main():
    start = time.perf_counter()
    results = await asyncio.gather(
        ask("A", 0.2), ask("B", 0.2), ask("C", 0.2))
    took = time.perf_counter() - start
    print(results)
    print("nhanh hơn làm lần lượt:", took < 0.5)

asyncio.run(main())
```

```text
['A xong', 'B xong', 'C xong']
nhanh hơn làm lần lượt: True
```

- `async def` khai báo một **coroutine**: hàm có thể tạm dừng.
- `await` nghĩa là "chờ việc này, trong lúc đó làm việc khác đi".
- `gather` chạy nhiều việc cùng lúc, trả kết quả **theo đúng thứ tự** bạn đưa vào.
- `asyncio.run` khởi động tất cả. Trong notebook thì viết thẳng `await main()`.

Ba việc 0,2 giây chạy cùng lúc nên chỉ mất khoảng 0,2 giây, thay vì 0,6.

## Đừng gọi 1000 cái một lượt

Hãng nào cũng giới hạn số lần gọi mỗi phút. **Semaphore** giống số bàn trong quán: hết bàn thì khách sau phải đợi.

```python
running = peak = 0

async def limited(i, gate):
    global running, peak
    async with gate:
        running += 1
        peak = max(peak, running)
        await asyncio.sleep(0.01)
        running -= 1
        return i * i

async def many():
    gate = asyncio.Semaphore(3)
    return await asyncio.gather(
        *(limited(i, gate) for i in range(8)))

print(asyncio.run(many()))
print("cùng lúc nhiều nhất:", peak)
```

```text
[0, 1, 4, 9, 16, 25, 36, 49]
cùng lúc nhiều nhất: 3
```

Dấu `*` bung dãy thành các tham số riêng.

## Một việc hỏng, cả nhóm vẫn chạy

Mặc định, một việc lỗi thì `gather` ném lỗi đó ra và bạn mất kết quả của những việc còn lại. Thêm `return_exceptions=True` để nhận lỗi như một kết quả bình thường:

```python
async def maybe(i):
    if i == 1:
        raise ValueError("tài liệu hỏng")
    return i

async def safe():
    out = await asyncio.gather(
        *(maybe(i) for i in range(3)),
        return_exceptions=True)
    for i, r in enumerate(out):
        bad = isinstance(r, Exception)
        print(i, "lỗi:" if bad else "được", r)

asyncio.run(safe())
```

```text
0 được 0
1 lỗi: tài liệu hỏng
2 được 2
```

## Với mô hình thật

```py
from anthropic import AsyncAnthropic

client = AsyncAnthropic()
gate = asyncio.Semaphore(5)

async def summarize(doc):
    async with gate:
        r = await client.messages.create(
            model="claude-opus-5-6",
            max_tokens=16000,
            messages=[{
                "role": "user",
                "content": f"Tóm tắt: {doc}"}])
    return "".join(b.text for b in r.content
                   if b.type == "text")

async def run_all(docs):
    return await asyncio.gather(
        *(summarize(d) for d in docs))
```

Nếu không cần kết quả ngay, nhiều hãng có chế độ xử lý theo lô (**batch**), chờ lâu hơn nhưng rẻ hơn.

## Khi nào async không giúp

async hợp với việc **chờ**: mạng, cơ sở dữ liệu, file. Việc bắt CPU **tính** liên tục (xử lý ảnh, huấn luyện) thì không nhanh hơn; dùng thư viện tính theo mảng hoặc `multiprocessing`.

## Dễ nhầm

- **Quên `await`**: bạn nhận về một coroutine chưa chạy, kèm cảnh báo "was never awaited".
- **Dùng `time.sleep` trong hàm async** làm đứng cả chương trình; dùng `asyncio.sleep`.
- **Không giới hạn số việc**, rồi bị chặn vì gọi quá nhanh.

## Nhớ nhanh

- async để tận dụng thời gian chờ.
- `gather` chạy cùng lúc, `Semaphore` giữ giới hạn.
- Luôn tính trước chuyện một vài việc sẽ lỗi.
