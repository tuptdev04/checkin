# Deploy ZSME Attendance Bot lên CloudPanel

Tài liệu này dùng cho VPS Ubuntu/Debian đã cài CloudPanel. Bot chạy native bằng
Node.js, Playwright và PM2; không sử dụng Docker.

## Kiến trúc

- CloudPanel tạo Node.js Site và một Site User riêng.
- PM2 giữ bot chạy nền và tự khôi phục sau khi VPS reboot.
- Playwright chạy Chromium headless để đăng nhập và thao tác ZSME.
- Telegram gửi nút xác nhận; bot chỉ chấm công sau khi đúng người dùng bấm nút.
- Secrets nằm trong `.env` trên VPS và không được upload lên Git.

Bot hiện không mở web server. Domain do CloudPanel tạo có thể trả về `502`, nhưng
điều này không ảnh hưởng Telegram bot. Không cần mở thêm firewall port ngoài SSH
và các port CloudPanel đang sử dụng.

## Giá trị mẫu

Thay các giá trị sau trong toàn bộ tài liệu:

```text
DOMAIN=attendance.example.com
SITE_USER=attendance
VPS_IP=203.0.113.10
SITE_ROOT=/home/attendance/htdocs/attendance.example.com
```

## 1. Tạo Node.js Site

Trong CloudPanel:

1. Chọn **+ Add Site**.
2. Chọn **Create a Node.js Site**.
3. Nhập domain hoặc subdomain, ví dụ `attendance.example.com`.
4. Chọn **Node.js 22 LTS**.
5. Đặt **App Port** là `3000`.
6. Tạo Site User riêng, ví dụ `attendance`.
7. Lưu mật khẩu Site User ở nơi an toàn hoặc thêm SSH public key.

App Port `3000` chỉ là cấu hình bắt buộc của Node.js Site. Phiên bản bot hiện tại
không nhận HTTP request trên port này.

## 2. Trỏ DNS

Nếu muốn domain phân giải được, tạo bản ghi:

```text
Type: A
Name: attendance
Value: VPS_IP
```

DNS không bắt buộc đối với Telegram bot. Bot chỉ cần VPS có thể kết nối outbound
tới `api.telegram.org` và `sme.myzens.net`.

## 3. Kiểm tra SSH bằng Site User

Trên Mac:

```bash
ssh SITE_USER@VPS_IP
```

Nếu VPS dùng SSH port khác:

```bash
ssh -p 2222 SITE_USER@VPS_IP
```

Kiểm tra Node.js:

```bash
node --version
npm --version
```

Node.js phải từ phiên bản 20 trở lên; khuyến nghị Node.js 22 LTS.

## 4. Upload source từ Mac

Chạy trên Mac:

```bash
cd /Users/tusmacbook/Documents/sme

rsync -av \
  --exclude='.git' \
  --exclude='.env' \
  --exclude='.data' \
  --exclude='node_modules' \
  ./ SITE_USER@VPS_IP:~/htdocs/DOMAIN/
```

Nếu SSH dùng port khác:

```bash
rsync -av -e 'ssh -p 2222' \
  --exclude='.git' \
  --exclude='.env' \
  --exclude='.data' \
  --exclude='node_modules' \
  ./ SITE_USER@VPS_IP:~/htdocs/DOMAIN/
```

Không upload `.env`, `.data` hoặc `node_modules` từ Mac.

## 5. Cài Node dependencies

SSH vào VPS bằng Site User:

```bash
ssh SITE_USER@VPS_IP
cd ~/htdocs/DOMAIN
npm ci --omit=dev
```

Kiểm tra:

```bash
npm test
npx playwright --version
```

## 6. Cài thư viện hệ thống cho Chromium

Bước này cần root hoặc user có `sudo`. SSH vào VPS bằng root/admin:

```bash
ssh root@VPS_IP
cd /home/SITE_USER/htdocs/DOMAIN
./node_modules/.bin/playwright install-deps chromium
```

Nếu đăng nhập bằng admin có sudo:

```bash
cd /home/SITE_USER/htdocs/DOMAIN
sudo ./node_modules/.bin/playwright install-deps chromium
```

Lệnh này cài các package Linux mà Chromium headless cần.

## 7. Cài Chromium bằng Site User

Quay lại SSH bằng Site User:

```bash
ssh SITE_USER@VPS_IP
cd ~/htdocs/DOMAIN
npx playwright install chromium
```

Xác minh browser đã được cài:

```bash
npx playwright install --list
```

Mỗi khi nâng phiên bản Playwright, cần chạy lại `npx playwright install chromium`.

## 8. Tạo file `.env`

Trong thư mục project trên VPS:

```bash
cd ~/htdocs/DOMAIN
cp .env.example .env
chmod 600 .env
nano .env
```

Điền các giá trị:

```env
TELEGRAM_BOT_TOKEN="TOKEN_BOTFATHER"
TELEGRAM_CHAT_ID="TELEGRAM_CHAT_ID"

ZSME_EMAIL="EMAIL_ZSME"
ZSME_PASSWORD="MAT_KHAU_ZSME"

TIME_ZONE=Asia/Ho_Chi_Minh
CHECK_IN_TIME=09:00
CHECK_OUT_TIME=18:00
WORK_DAYS=1,2,3,4,5
SCHEDULE_GRACE_MINUTES=10
APPROVAL_TTL_MINUTES=30

HEADLESS=true
DATA_DIR=.data
ZSME_BASE_URL=https://sme.myzens.net
```

Lưu trong nano bằng `Ctrl+O`, Enter, rồi `Ctrl+X`.

Không gửi token hoặc mật khẩu qua chat. Không commit `.env`. VPS phải là máy bạn
tin tưởng vì nó lưu Telegram token, ZSME password và cookie đăng nhập.

## 9. Test bot trước khi chạy nền

```bash
cd ~/htdocs/DOMAIN
npm start
```

Telegram phải nhận:

```text
Bot chấm công ZSME đã khởi động.
```

Trong Telegram, gửi:

```text
/status
```

Nếu bot phản hồi trạng thái ZSME, nhấn `Ctrl+C` trên SSH để dừng lần chạy test.

Có thể gửi `/checkin` hoặc `/checkout` để kiểm tra nút xác nhận. Chọn **Bỏ qua**
nếu không muốn tạo bản ghi chấm công thật.

## 10. Cài PM2

Theo CloudPanel, PM2 nên được cài và chạy bằng Site User:

```bash
npm install pm2@latest -g
pm2 --version
```

Nếu npm không cho cài global, kiểm tra Site User đang dùng Node.js/NVM do
CloudPanel cung cấp:

```bash
which node
which npm
echo "$PATH"
```

Không chạy PM2 của bot bằng root.

## 11. Chạy bot bằng PM2

```bash
cd ~/htdocs/DOMAIN
pm2 start npm --name zsme-attendance -- start
pm2 save
```

Kiểm tra:

```bash
pm2 status
pm2 logs zsme-attendance --lines 100
```

Trạng thái phải là `online`.

## 12. Tự khởi động sau reboot

Lấy PATH hiện tại:

```bash
echo "$PATH"
```

Mở crontab của Site User:

```bash
crontab -e
```

Thêm hai dòng, thay phần PATH bằng kết quả lệnh vừa chạy:

```cron
PATH=/home/SITE_USER/.nvm/versions/node/v22.x.x/bin:/usr/local/bin:/usr/bin:/bin
@reboot pm2 resurrect >/dev/null 2>&1
```

Lưu rồi kiểm tra:

```bash
crontab -l
pm2 save
```

Có thể reboot VPS để kiểm thử:

```bash
sudo reboot
```

Sau khi VPS lên lại:

```bash
ssh SITE_USER@VPS_IP
pm2 status
```

## 13. Kiểm tra Telegram

Gửi lần lượt:

```text
/status
/checkin
/checkout
```

Kỳ vọng:

- `/status` trả về `đang làm việc` hoặc `đang nghỉ làm`.
- `/checkin` và `/checkout` chỉ tạo nút xác nhận.
- ZSME chỉ được bấm sau khi người dùng nhấn nút Telegram.
- Nút hết hạn sau 30 phút và chỉ dùng được một lần.

## 14. Xem log và quản lý tiến trình

```bash
pm2 status
pm2 logs zsme-attendance
pm2 restart zsme-attendance
pm2 stop zsme-attendance
pm2 start zsme-attendance
```

Xoá tiến trình khỏi PM2:

```bash
pm2 delete zsme-attendance
pm2 save
```

## 15. Cập nhật phiên bản mới

Upload lại source từ Mac bằng lệnh `rsync` ở bước 4, sau đó trên VPS:

```bash
cd ~/htdocs/DOMAIN
npm ci --omit=dev
npx playwright install chromium
npm test
pm2 restart zsme-attendance
pm2 logs zsme-attendance --lines 50
```

Không dùng `rsync --delete` nếu chưa kiểm tra kỹ vì có thể xoá `.env` hoặc dữ
liệu runtime trên VPS.

## 16. Backup và bảo mật

Không cần backup Chromium cache. Những dữ liệu cần bảo vệ:

```text
.env
.data/browser-profile
.data/scheduler-state.json
```

Khuyến nghị:

- Chỉ cho Site User đọc `.env`: `chmod 600 .env`.
- Dùng SSH key và tắt đăng nhập root bằng mật khẩu sau khi cấu hình xong.
- Không mở app port `3000` trực tiếp ra Internet.
- Không chạy hai instance bot cùng Telegram token.
- Không chia sẻ cookie ZSME hoặc Telegram bot token.

## 17. Gỡ bot khỏi VPS

Trước tiên dừng PM2:

```bash
pm2 delete zsme-attendance
pm2 save
```

Sau đó mới xoá source và dữ liệu nếu thực sự không cần khôi phục:

```bash
rm -rf ~/htdocs/DOMAIN
rm -rf ~/.cache/ms-playwright
```

Hai lệnh cuối xoá vĩnh viễn source, secrets, cookie và browser cache của Site
User. Chỉ chạy sau khi đã xác nhận đúng Site User và đúng domain.
