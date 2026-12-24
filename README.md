# Claude Usage Widget

Widget cho GNOME Shell 50, hiện mức dùng gói Claude trên hình nền, kèm một con Claude pixel đi lại trên mép thẻ.

![Các khung hình của widget](xem-truoc.png)

- Phần trăm đã dùng của phiên 5 giờ và của tuần, kèm thời gian còn lại tới lúc reset
- Thanh chuyển vàng từ 80%, đỏ từ 95%
- Thanh RAM cập nhật mỗi 3 giây; từ 85% con Claude toát mồ hôi
- Số usage cập nhật mỗi 5 phút bằng `claude -p "/usage"`, không tốn token và không đọc file đăng nhập
- Con Claude đi, chớp mắt, vẫy tay, nhảy, và giơ phong bì khi có số mới

Đây là dự án cá nhân, không phải sản phẩm của Anthropic.

## Cần có

- GNOME Shell 50 (đã thử trên Ubuntu 26.04, Wayland)
- [Claude Code](https://code.claude.com) đã đăng nhập bằng gói thuê bao

## Cài đặt

```bash
mkdir -p ~/.local/share/gnome-shell/extensions
cp -r claude-usage@minhanh.local ~/.local/share/gnome-shell/extensions/
```

Đăng xuất, đăng nhập lại, rồi bật:

```bash
gnome-extensions enable claude-usage@minhanh.local
```

## Tùy chỉnh

Sửa mấy hằng số ở đầu `extension.js`: `REFRESH_MINUTES`, `CORNER`, `MARGIN`, `BAR_WIDTH`, `RAM_SECONDS`, `RAM_HOT_PERCENT`. Đăng nhập lại để áp dụng.

## Test

```bash
gjs -m test-usage.js
```

## Hạn chế

- Widget chỉ để xem, không bấm được.
- Số liệu đọc từ phần chữ mà `/usage` in ra, nên có thể phải sửa `usage.js` nếu Claude Code đổi cách in.

## Giấy phép

[MIT](LICENSE)
