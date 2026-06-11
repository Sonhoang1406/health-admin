# admin-health-management

## Tổng quan

Frontend admin này đã được bổ sung một trang quản trị hợp nhất:

- `management.html`: quản lý bác sĩ, bệnh nhân, lịch khám, bài viết trên cùng một màn hình
- CRUD doctor/patient/appointment/article bám theo backend trong `health-management.zip`
- Test tự động bằng `node:test`
- Static server nội bộ để chạy localhost mà không cần cài thêm package

## Các route chính

- `management.html`: trang quản trị mới
- `doctors.html`: redirect sang `management.html#doctors`
- `patients.html`: redirect sang `management.html#patients`
- `appointment.html`: redirect sang `management.html#appointments`
- `articles.html`: redirect sang `management.html#articles`

## API backend đang dùng

Frontend hiện mặc định dùng cùng URL deploy với Flutter app:

- `https://son.ndwcdy.me/api/v1`

URL local cũ đã được giữ lại dưới dạng comment trong code:

- `http://localhost:8080/api/v1`

Backend request paths trong web này vẫn nối thêm `/core/...`, nên endpoint thực tế đang gọi là:

- `https://son.ndwcdy.me/api/v1/core/...`

Backend trong file zip từng khai báo:

- port: `8080`
- context path: `/api/v1/core`

Nếu anh muốn ép frontend dùng URL khác, mở DevTools trên trình duyệt và chạy:

```js
localStorage.setItem('api_base_url', 'https://son.ndwcdy.me/api/v1');
location.reload();
```

Nếu muốn quay lại cơ chế tự động:

```js
localStorage.removeItem('api_base_url');
location.reload();
```

## Chạy frontend ở localhost

Yêu cầu:

- Node.js 18+ (máy hiện tại đã có Node 18)

Bước chạy:

1. Mở terminal tại thư mục project này.
2. Chạy static server:

```bash
npm run serve
```

3. Mở trình duyệt tại:

```text
http://127.0.0.1:5500/management.html
```

Nếu anh muốn đổi cổng:

```bash
PORT=3000 npm run serve
```

## Chạy backend local

Nếu anh muốn quay lại backend local, set thủ công:

```js
localStorage.setItem('api_base_url', 'http://localhost:8080/api/v1');
location.reload();
```

Tối thiểu anh cần:

1. Giải nén `health-management.zip`
2. Chạy backend Spring Boot trên cổng `8080`
3. Đảm bảo CORS cho frontend local nếu backend đang chặn request từ browser
4. Dùng tài khoản có quyền `ADMIN` để đăng nhập

## Chạy test tự động

Chạy toàn bộ test:

```bash
npm test
```

Chạy integration CRUD thật với backend deploy hoặc một backend anh chỉ định:

```bash
BASE_URL=https://son.ndwcdy.me/api/v1/core \
TEST_EMAIL=mark.johnson@example.com \
TEST_PASSWORD=12332145 \
npm run test:live-crud
```

File report sẽ được ghi ra:

```text
tests/live-crud-report.json
```

Test hiện tại kiểm tra:

- chọn đúng API base URL theo môi trường
- normalize dữ liệu backend cho doctor/patient/appointment/article
- filter/search dữ liệu
- phân trang
- build payload cho create/update
- tính toán overview metric

## Kết quả verify đã chạy

Tôi đã chạy thành công:

```bash
npm test
```

Kết quả:

- `1` test file pass
- `0` fail

Ngoài ra tôi đã check cú pháp thành công cho:

- `scripts/serve.mjs`
- `assets/js/management.js`

## Ghi chú triển khai CRUD

### Doctor

- Create: `POST /core/auth/register` với role `DOCTOR`
- Update profile: `POST /core/users/update-doctor?doctorId=...`
- Delete: `GET /core/users/delete-doctor?doctorId=...`

### Patient

- Create: `POST /core/auth/register` với role `USER`
- Update profile: `POST /core/users/update-user?userId=...`
- Delete: `GET /core/users/delete-user?userId=...`

### Appointment

- Create: `POST /core/appointments/create`
- Update: `PUT /core/appointments/update`
- Delete: `DELETE /core/appointments/delete/{id}`

### Article

- Create: `POST /core/articles/create?userId=...`
- Update: `POST /core/articles/update?userId=...`
- Delete: `DELETE /core/articles/delete?userId=...&id=...`

## Lưu ý

- Trong môi trường sandbox của tôi, việc bind cổng localhost bị chặn nên tôi không thể smoke test bằng browser/server trực tiếp tại đây.
- Điều đó không ảnh hưởng đến code chạy local trên máy của anh; script `npm run serve` đã được chuẩn bị sẵn để anh chạy trực tiếp.
