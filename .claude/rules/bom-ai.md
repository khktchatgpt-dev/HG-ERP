---
paths:
  - 'src/modules/dept/technical/bom-*'
  - 'src/components/technical/BomAi*'
  - 'src/lib/bom-*'
  - 'src/app/api/dept/technical/**'
---

## Đọc file BOM bằng AI (`bom-ai.*`)

Trích định mức từ file BOM (.xlsx / PDF / ảnh) thành **bản nháp** cho hồ sơ SP.

- **Không mở đường ghi mới.** Service chỉ trả draft; UI (`BomAiImport.tsx`) cho
  người dùng soi rồi lưu qua đúng route `parts/bulk` mà lưới gõ tay đang dùng —
  vẫn qua `productPartsBulkSchema` + `calcPartDerived`.
- **Mô hình chỉ TRÍCH, không TÍNH.** Khối lượng / tổng dài / diện tích / m³ do
  `bom-calc.ts` tính lại. Đừng nhận số học của mô hình cho thứ đi vào giá thành.
- **Seam đổi nhà cung cấp**: `bom-ai.provider.ts` giữ interface `BomExtractor` +
  prompt + cách chọn adapter; `bom-ai.anthropic.ts` / `bom-ai.gemini.ts` chỉ còn
  việc gọi HTTP. Cả hai dùng CHUNG một JSON Schema, nên chấm điểm hai bên là đổi
  một biến env. Chọn xong thì xoá adapter kia + gỡ dependency của nó.
- **BẪY**: đừng sinh JSON Schema bằng `z.toJSONSchema(productPartsBulkSchema)` —
  structured outputs (cả hai bên) không nhận `minimum`/`maxLength`/`pattern`.
  `buildExtractJsonSchema()` viết tay schema "gầy", zod kiểm lại ở server. Có
  test canh chính điều này trong `bom-ai.schema.test.ts`.
- **`.xlsx` đi đường lưới ô** (`lib/bom-grid.ts`) chứ không phải vision: rẻ hơn
  nhiều lần, chính xác hơn, và là đường duy nhất lấy được `source_ref` (địa chỉ
  ô nguồn) cho người kiểm. File `.xls` đời cũ exceljs không đọc được — báo người
  dùng lưu lại thành .xlsx.
- **Gemini: ghim model, đừng dùng alias.** `gemini-flash-latest` trả 503
  UNAVAILABLE liên tục (đo 17/08/2026). Mặc định là `gemini-3.5-flash`. Kèm
  `withRetry` giãn cách vì `@google/genai` KHÔNG tự retry 5xx — request nhỏ đi
  lọt trong khi request thật (prompt + lưới + schema) 503 trên cùng model, tức
  là lỗi công suất theo kích thước. SDK Anthropic tự retry nên không cần.
- Lỗi nhà cung cấp được DỊCH sang câu người dùng đọc được (`translateGeminiError`
  / `translateAnthropicError`) — quá tải thì bảo chờ, cấu hình sai thì bảo đi
  sửa. Không dịch thì mọi thứ rơi ra "Internal server error".
- **Ghi bản nháp đi qua `parts/ai-apply`** (cả bản nháp một lượt), KHÔNG lặp
  `parts/bulk` từng khối: chế độ `replace` phải xoá xong mọi nhóm liên quan rồi
  mới ghi, chia nhỏ là khối sau cắn vào khối trước. `replace` chỉ xoá các NHÓM có
  trong bản nháp (`deletePartsByGroups`) — file chỉ nói về khung thì đừng xoá bao
  bì ai đó nhập tay. Màn duyệt luôn bày số dòng đang có (`meta.existing`) vì rất
  nhiều hồ sơ đã được `bom-import-all.mjs` nạp sẵn từ chính file đó.
- **Tạo SP mới từ file BOM**: `/products` → "Tạo từ file BOM"
  (`BomAiNewProduct.tsx` → `products/from-bom`). Bật `withProduct` để đọc thêm
  khối thông tin chung ở đầu file (TÊN SP, MÃ K.HÀNG, KTSP, Nhiên Liệu, KTBB,
  NW/GW). KTSP dạng `590x720/1060x1100/840` = W × D(mở) × H(mở) → `*_open_mm`.
  Mã HG trùng thì service bỏ trống để người dùng xin mã mới, không để họ ăn lỗi
  CODE_TAKEN sau khi đã duyệt xong cả form.
- **Lấy kèm ảnh + file khi tạo SP**: bóc ảnh nhúng
  (lấy ảnh LỚN NHẤT — biểu mẫu hay có logo ở header, lấy ảnh đầu là dính logo);
  đính file BOM (doc_type ) + ảnh () qua
  rồi set . Hai việc này làm SAU CÙNG và
  NUỐT LỖI: hỏng khâu đính file mà ném ra thì người dùng tưởng lượt Tạo thất bại
  và bấm lại → SP trùng. Client gửi LẠI file lúc bấm Tạo (không giữ ở server
  giữa hai nhịp, tránh file mồ côi khi người dùng bỏ ngang).
- **Lấy kèm ảnh + file khi tạo SP**: `readWorkbookImages` bóc ảnh nhúng — lấy
  ảnh LỚN NHẤT chứ không phải ảnh đầu tiên (biểu mẫu hay có logo ở header, lấy
  ảnh đầu là mọi SP đều mang ảnh logo). `createFromBom` đính file BOM
  (`doc_type: bom`) + ảnh (`image`) qua `uploadFromServer` rồi set
  `image_file_id`. Hai việc này làm SAU CÙNG và NUỐT LỖI có chủ ý: hỏng khâu
  đính file mà ném ra thì người dùng tưởng lượt Tạo thất bại và bấm lại → SP
  trùng; trả cờ `saved_file`/`saved_image` để toast nói thật. Client gửi LẠI
  file lúc bấm Tạo, không giữ ở server giữa hai nhịp (tránh file mồ côi khi
  người dùng đọc xong rồi bỏ ngang).
- **Mã SP theo đúng quy tắc đánh số**, không gõ tay: file không ghi mã HG thì xin
  `/next-code?type=&material=`; đổi Loại / Vật liệu khung là cấp lại (hai thứ đó
  nằm ngay trong mã); `CODE_TAKEN` thì xin số mới rồi bảo bấm lại — cùng cách
  `ProductForm.tsx` làm. Còn ô "gõ tay" cho SP mã cũ không theo quy tắc.
- Khối thuộc tính đọc thêm `customer_name` (thường CHỈ nằm trong TÊN FILE:
  `BOM_MERXX_…` → MERXX, nên `filename` được truyền vào prompt), `unit`, và
  **thông số in LSX** → `tech_spec` (Sơn/Gỗ/Kính/Nệm — đọc từ tiêu đề khối, BOM
  không ghi thì trống). CỐ Ý KHÔNG đọc: khối ISO (người tạo = `owner_id` theo
  phiên đăng nhập + `created_at`, không chép chữ ký giấy), kích thước mở, và ô
  "Khối lượng" (là tổng tính từ định mức — app tự tính, tránh hai nguồn một số).
