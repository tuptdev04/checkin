# Bot Telegram xác nhận chấm công ZSME

Bot gửi nút xác nhận qua Telegram vào 09:00 và 18:00, từ Thứ 2 đến Thứ 6.
Bot **chỉ thao tác ZSME sau khi người dùng bấm xác nhận**. Mỗi nút chỉ dùng được
một lần và mặc định hết hạn sau 30 phút.

## Yêu cầu

- Node.js 20 trở lên.
- Máy chạy bot phải còn bật và có Internet. Muốn chạy khi Mac tắt, triển khai
  project lên một máy chủ/VPS luôn hoạt động.
- Tài khoản Telegram và quyền tạo bot qua `@BotFather`.

## 1. Cài đặt

```bash
npm install
npx playwright install chromium
cp .env.example .env
```

Không commit `.env` hoặc thư mục `.data`; hai đường dẫn này đã được đưa vào
`.gitignore`.

## 2. Tạo Telegram bot

1. Mở Telegram, chat với `@BotFather`.
2. Gửi `/newbot`, đặt tên và username cho bot.
3. Chép token BotFather cấp vào `TELEGRAM_BOT_TOKEN` trong `.env`.
4. Nhắn `/start` cho bot mới.
5. Chạy:

   ```bash
   npm run telegram:id
   ```

6. Chép ID của private chat vào `TELEGRAM_CHAT_ID`.

Telegram dùng `getUpdates` để bot nhận tin nhắn và callback từ các nút. Không
chạy đồng thời một webhook hoặc một tiến trình bot thứ hai với cùng token.

## 3. Đăng nhập ZSME

Cách ưu tiên là lưu một profile trình duyệt riêng:

```bash
npm run login
```

Đăng nhập trong cửa sổ Chromium, đợi tới Dashboard rồi nhấn Enter ở Terminal.
Phiên đăng nhập được lưu trong `.data/browser-profile`.

Nếu muốn bot tự đăng nhập lại khi session hết hạn, khai báo thêm `ZSME_EMAIL` và
`ZSME_PASSWORD` trong `.env`. Đây là dữ liệu nhạy cảm; trên máy chủ nên dùng
secret manager thay vì chép vào source code hoặc Docker image.

## 4. Chạy

```bash
npm start
```

Các lệnh Telegram:

- `/status`: kiểm tra trạng thái ZSME.
- `/checkin`: tạo nút xác nhận check-in ngay.
- `/checkout`: tạo nút xác nhận check-out ngay.
- `/help`: xem hướng dẫn.

Bot đồng thời gửi một bàn phím Telegram cố định với ba nút **Check-in**,
**Check-out** và **Trạng thái**, nên không bắt buộc phải gõ slash command. Hai
nút chấm công thực hiện ngay sau một lần bấm; bot vẫn đọc trạng thái trước để
không gửi thao tác trùng.

Lịch mặc định:

- Thứ 2–Thứ 6.
- Check-in lúc 09:00.
- Check-out lúc 18:00.
- Múi giờ `Asia/Ho_Chi_Minh`.

Có thể thay đổi các giá trị trong `.env`. `SCHEDULE_GRACE_MINUTES=10` cho phép
bot vừa khởi động trễ vài phút vẫn gửi lời nhắc.

## Vận hành lâu dài

Trên Mac, chạy bằng `launchd` hoặc một process manager và tắt chế độ sleep nếu
cần thông báo đúng giờ. Nếu máy thường xuyên tắt, dùng VPS/container có persistent
volume cho `.data`; không chạy hai instance cùng lúc vì Telegram long polling và
profile Chromium không hỗ trợ dùng đồng thời.

### VPS Ubuntu/Debian không dùng Docker

Bot có thể chạy native bằng Node.js và `systemd`. Service mẫu nằm tại
`deploy/zsme-attendance.service`; secrets mẫu nằm tại
`deploy/zsme-attendance.env.example`.

Trên VPS, cài Node.js 20 trở lên, sau đó tạo user và thư mục riêng:

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin zsmebot
sudo mkdir -p /opt/zsme-attendance /var/lib/zsme-attendance
sudo chown -R zsmebot:zsmebot /opt/zsme-attendance /var/lib/zsme-attendance
```

Chép source vào `/opt/zsme-attendance`, rồi cài package:

```bash
cd /opt/zsme-attendance
sudo -u zsmebot npm ci --omit=dev
sudo npx playwright install-deps chromium
sudo -u zsmebot env PLAYWRIGHT_BROWSERS_PATH=/opt/zsme-attendance/.playwright \
  npx playwright install chromium
```

Playwright yêu cầu browser binary khớp với phiên bản package và các thư viện hệ
thống của Chromium phải có trên Linux.

Tạo secrets trực tiếp trên VPS:

```bash
sudo install -m 600 -o root -g root \
  deploy/zsme-attendance.env.example /etc/zsme-attendance.env
sudoedit /etc/zsme-attendance.env
```

Không gửi token hoặc mật khẩu qua chat. Sau khi điền đủ bốn biến đầu tiên, cài
và bật service:

```bash
sudo install -m 644 deploy/zsme-attendance.service \
  /etc/systemd/system/zsme-attendance.service
sudo systemctl daemon-reload
sudo systemctl enable --now zsme-attendance
sudo systemctl status zsme-attendance
```

Xem log:

```bash
sudo journalctl -u zsme-attendance -f
```

Service chạy dưới user `zsmebot`, chỉ được ghi vào `/var/lib/zsme-attendance`,
tự restart khi lỗi và tự chạy sau khi VPS reboot.

### VPS bằng Docker (tùy chọn)

Project có sẵn `Dockerfile` và `compose.yaml` để chạy trên VPS:

```bash
docker compose up -d --build
```

Khi chạy headless trên VPS, nên khai báo `ZSME_EMAIL` và `ZSME_PASSWORD` qua
secret của nhà cung cấp hoặc file `.env` có quyền truy cập hạn chế. Không đưa
file `.env` vào image hoặc repository. Image dùng Playwright 1.62.0 đồng bộ với
phiên bản đã khóa trong `package-lock.json`.

## Kiểm thử

```bash
npm test
```

Test không bấm chấm công thật. Luồng thật chỉ chạy sau callback xác nhận từ đúng
Telegram chat đã cấu hình.
