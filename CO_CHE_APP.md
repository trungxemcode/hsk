# Cơ chế app HSK — Hướng dẫn thao tác an toàn cho AI

Đối chiếu mã nguồn tại commit `68968ee` ngày 27/10/2026, bản PWA **3.20.9**. Đây là bản đồ thao tác, không phải bằng chứng rằng mọi dịch vụ live đã được kiểm tra. Khi code thay đổi, đối chiếu lại trước khi dùng lệnh. Ghi chú phiên bản cũ trong tài liệu khác có thể đã hết hiệu lực.

## 1. Đọc trước khi sửa

1. Đọc `AGENTS.md`, tài liệu này, `docs/ai/FEATURE_PRESERVATION.md` và mục liên quan trong `tools/feature-contract.json`.
2. Chạy `git status -sb`, `git branch --show-current`, `git log -1 --oneline`, `git fetch origin main`. Không reset/ghi đè checkout đang có thay đổi. Nếu cần, tạo worktree riêng từ `origin/main`.
3. Khi tiếp tục việc cũ, đọc `docs/ai/TASK_STATE.md`. Tra `docs/ai/PROJECT_MAP.md` đúng tính năng; phần lịch sử không thay thế code thực tế.
4. Xác định yêu cầu sửa UI, nội dung, dữ liệu, backend hay triển khai. Không deploy backend để sửa giao diện.
5. Tạo nhánh riêng; sửa tối thiểu; kiểm tra; commit; mở PR. Chỉ merge/deploy khi chủ dự án cho phép.

Nguồn chính: https://github.com/trungxemcode/hsk, nhánh `main`. Trên máy chủ dự án, `C:\Users\LENOVO\hsk` là checkout ưu tiên; vẫn phải kiểm tra branch/trạng thái thực tế. Không coi thư mục cũ `C:\New folder\hsk` là một app độc lập.

## 2. App này là gì, không được suy đoán là gì

Đây là web tĩnh HTML/CSS/JavaScript thuần, có PWA/service worker, backend Cloudflare và tài khoản Firebase. Không có bước build frontend React/Vite/npm thông thường. Không tự thêm framework hay chuyển toàn bộ sang ES modules để sửa một lỗi nhỏ.

Trên điện thoại hiện dùng cùng web app với layout responsive và chế độ cài màn hình chính. Repository hiện không có dự án native iOS/Android hoặc cấu hình Capacitor. Không mô tả PWA như file IPA/APK đã được tạo.

```mermaid
flowchart TD
  A["index.html + CSS"] --> B["loader.js"]
  B --> C["Dữ liệu học + app.js"]
  B --> D["Module nhạc độc lập"]
  A --> E["Các module tính năng"]
  C --> F["Lưu thiết bị / đồng bộ tài khoản"]
  E --> F
  E --> G["Worker AI / kho nhạc"]
```

## 3. Luồng khởi động và điểm cắm

| Điểm | Chủ sở hữu / nhiệm vụ | Quy tắc khi nối code |
|---|---|---|
| `index.html` | DOM chính, các panel, CSS, classic scripts | Giữ ID, thứ tự script và đường dẫn gốc; CSS có cascade nhiều lớp |
| `loader.js` | Tải dữ liệu và nhạc độc lập; chẩn đoán tải | Không để lỗi nhạc chặn dữ liệu học hoặc ngược lại |
| `content/data/` | 10 gói: words, dictionarySupplement, checkedPracticeExamples, exampleMetadata, wordRelationsData, usageFactsData, confusableGroups, contextQuizBank, visualConfusions, hskConfusionIndex | Mỗi gói có JS và gzip; bản thường là fallback, không phải bản thừa |
| `src/utils/text.js`, `src/utils/format.js`, dictionary core/search, `src/ui/dictionary-relations.js` | Helper dùng trước `app.js` | Không đổi thứ tự hoặc tự bọc scope; các classic script chia sẻ binding |
| `app.js` | Trạng thái học, thẻ, tìm kiếm, chấm và SRS hiện hữu | Không tạo nguồn tiến độ/SRS thứ hai trong lớp UI |
| `src/modules/shell/studio.js` | Điều hướng, hub/panel, `HSKStudio`, công cụ tìm kiếm | Dùng route có sẵn qua `HSKStudio.navigate(...)`; không chỉ đổi class rồi bỏ lifecycle |
| `src/modules/shell/mobile-ux.js` | Chuyển DOM responsive, sheet, focus học, loading | Không clone nút có handler; giữ vị trí phục hồi desktop, focus/scroll |
| `src/modules/shell/home-overview.js` | Trang chủ, từ vựng/ngày, tiến độ, CTA | Chỉ trình bày tiến độ thật; không tự thưởng điểm khi xem/nghe từ |
| `redesign.css`, `style.css`, `studio-layout.css`, `mobile-ux.css`, `ui-buttons.css` | Token, layout và lớp giao diện | Kiểm tra selector thắng thực tế; dùng token hiện có, tránh chồng override vô hạn |

Thanh bên PC và drawer dùng chung nhóm chức năng lớn. Công cụ chỉ dẫn tới Tra cứu & dịch (Tra cứu, Vẽ chữ, Đọc ảnh). Khi người dùng gửi truy vấn, Tra cứu ưu tiên mục từ khớp, xếp theo tần suất từ wordFrequency trong cùng nhóm, rồi tự dịch ngay trong trang nếu không có kết quả phù hợp. Gõ để xem gợi ý không kích hoạt dịch câu. Nút tùy chỉnh mở lại chiều dịch và HSK của bộ dịch cũ. Các kiểu luyện/ôn đi qua màn chọn chế độ. `studio.js:title()` dùng `menuRoute` để tô đúng mục cha khi mở chế độ con, giữ route/API và dữ liệu từng chế độ.

Vẽ chữ mở hộp thoại ngay trong Tra cứu, trượt từ đáy trên di động. Sau 400 ms ngừng vẽ, bộ nhận dạng cục bộ chuẩn hóa nét theo trọng tâm/độ lệch chuẩn, kết hợp hướng nét đa tỉ lệ (`3×3` + `6×6` × 6 hướng) với hướng nét trích từ khung xương mẫu Tomoe, rồi xếp hạng lại bằng gán nét con mượt (Hungarian) và đám mây điểm định hướng 4D (bất biến thứ tự, chiều, tách/nối nét). Chỉ làm mượt các điểm vẽ sát nhau, giữ nguyên định dạng bitmap cá nhân 32×32 đã lưu. Nút Xong giữ nền trong suốt khi auto-focus trên iOS và chỉ tô tint nhẹ khi chạm/focus. Chọn chữ để chèn vào vị trí con trỏ trong ô tra cứu và viết tiếp. Xong giữ nội dung, Tìm kiếm gửi biểu mẫu tra cứu chung. Trên điện thoại, chỉ phiên học/thi mới dùng focus toàn màn hình. Menu Công cụ gộp đường vào dịch văn bản/ảnh; trong màn ảnh, `ocrFast` là thao tác chính, `ocrRead` được chuyển vào `mobileOCROptions`. Giữ chính nút có handler và phục hồi vị trí, nhãn khi về desktop.

Loader ưu tiên `DecompressionStream` cho `.js.gz`, fallback `.js` nếu API/file nén không dùng được. Helper → `app.js` → các cầu nối phải đúng thứ tự. Nhạc có `HSKMusicLoad.start()`, promise tải dùng chung và retry; không buộc người dùng chờ toàn bộ kho từ mới nghe nhạc.

Các event cần tra tại nơi phát/lắng nghe: `hsk-lessons-ready`, `hsk-account-ready`, `hsk-plan-change`, `hsk-flashcard-change`, `hsk-music-ready`, `hsk-chinese-voice-change`. Chúng không bảo đảm cùng thời điểm. Kiểm tra module đã sẵn sàng, hủy listener/tác vụ khi không còn hợp lệ; không giả lập event để vượt kiểm tra.

## 4. Bản đồ tính năng và ranh giới dữ liệu

| Tính năng | File/thư mục cần xem đầu tiên | Không làm hỏng |
|---|---|---|
| Bài học | `src/modules/lessons/`, `lessons-data.json`, `lesson-content-hsk*.json` | ID bài/từ, ví dụ, bằng chứng hoàn thành, đọc và grading |
| Luyện phát âm | `src/modules/speaking/` | Thu dự phòng bằng `MediaRecorder` và điều chỉnh ngưỡng giọng nhỏ theo nhiễu. Điện thoại ưu tiên nhận diện tiếng Trung trực tiếp trên bản thu khi người dùng đã tải gói Offline. Máy tính có mạng dùng nhận diện của trình duyệt. Đối chiếu từng chữ theo thứ tự với kết quả nhận diện đã chốt. Điểm thanh điệu được tính riêng. |
| Mục tiêu/lịch học | `src/modules/planner/`, placement | Mục tiêu học khác bộ lọc tìm từ; kết quả đánh giá không tự chứng minh thuộc từ |
| Luyện tập/SRS | `app.js`, `src/modules/practice/` | Lịch đến hạn, điểm, lỗi sai, tập từ thật đang chọn |
| Đề thi | `src/modules/exams/`, `content/drive-hsk/`, Drive audio/exam manifests | Câu hỏi, đáp án, ảnh/audio, thời gian và kết quả |
| Tra cứu/viết tay | `src/modules/dictionary/`, `src/modules/handwriting/`, `handwriting-worker.js` | Phân biệt nhận dạng offline, model tải tùy chọn và AI online |
| Dịch/OCR/chat bài học | `src/modules/translation/` | Auth, hủy yêu cầu, context và trạng thái loading thực |
| Đọc AI/coach | `src/modules/reading/`, `src/modules/ai-coach/` | Schema kết quả, lịch sử/cache theo scope, bài/cấp HSK |
| Sổ từ vựng | `src/modules/notebook/` | CRUD, dữ liệu cá nhân, nút lưu không tự ghi mastery |
| Tài khoản/đồng bộ | `src/modules/account/`, `firestore.rules`, `firebase.json` | Phân vùng UID, guest, tiến độ offline, merge và logout |
| Sao lưu | `src/modules/backup/` | Schema/validation, nhập lại, chống ghi chéo tài khoản |
| Học rảnh tay | `src/modules/passive/`, speech | Queue theo tập từ, pause/stop, hủy giọng khi đổi phiên |
| Giọng đọc | `src/modules/speech/` | Giọng thiết bị, Yunjian tùy chọn, hủy/race và rollback tải |
| Dọn bộ nhớ | `src/modules/shell/storage-cleanup.js` | Chỉ xóa download tùy chọn được cho phép; không xóa tiến độ/app cache bừa bãi |

Các tên `window.HSK...` là API hiện hữu, không phải lời mời gọi bất kỳ hàm nội bộ nào. Tra nơi export để biết chữ ký thật: `HSKStudio`, `HSKLessons`, `HSKLessonNav`, `HSKPlanner`, `HSKStudyStore`, `HSKSpeech`, `HSKVoiceManager`, `HSKMusic`, `HSKAccountBackup`, `HSKSearchTools`. Giữ API công khai và các consumer khi refactor.

### Lưu trữ và async

- Tiến độ hiện có gồm các khóa như `hsk-flashcards-progress-v1`, `hsk-flashcards-mistakes-v1`, `hsk-memory-preferences-v1`. Đây là ví dụ, không phải danh sách đầy đủ: tìm mọi consumer trước khi sửa khóa/schema.
- Không đổi ID từ/bài, khóa localStorage, database/store IndexedDB hoặc Firestore chỉ để “làm sạch”. Migration phải có fallback, thử dữ liệu cũ và khả năng phục hồi.
- Guest và tài khoản là hai scope; phản hồi tới muộn sau logout/đổi UID không được ghi vào scope mới. Giữ các serial/revision/token kiểm tra yêu cầu hiện tại.
- Không xóa toàn bộ localStorage/IndexedDB/cache để sửa một UI bug. Không đưa dữ liệu thật của người học vào fixture/test.
- Không để tác vụ AI lỗi làm mất nội dung trước đó. Chỉ ghi cache/kết quả sau validation và kiểm tra yêu cầu còn hợp lệ.

## 5. Cơ chế nhạc hiện tại

`loader.js` tải music core, lyrics core, transcript, lyrics UI, SoundCloud adapter, legacy cleanup rồi `music.js`. `music-config.json.cloudEndpoint` chỉ kho nhạc R2; `enabled:false` cùng `endpoint:""` không đồng nghĩa phải tắt kho R2.

Nhạc giải trí hiện phát audio công khai từ kho R2. Người nghe có thể lưu ngữ cảnh link/playlist cá nhân; không tự biến một link chưa nhập kho thành luồng YouTube nền. Nhập YouTube của chủ kho đi qua hàng đợi Worker → GitHub Actions → `tools/music-import-runner.py` → audio nhập R2. Giữ tách biệt quyền gửi link cá nhân với quyền xuất bản/xóa kho.

| Phần | Điểm cắm | Ràng buộc |
|---|---|---|
| UI/playback | `src/modules/music/music.js` | Giữ singleton audio, lifecycle và ý định phát; không remount audio khi đổi route hoặc redraw |
| R2 server | `server/music/cloud-worker.mjs`, `import-jobs.mjs`, `youtube-search.mjs` | Firebase owner xác thực ở server; client ẩn nút không đủ bảo mật |
| HTTP audio | Native MP3/M4A, Range/HEAD/ETag | Không đổi thành tải toàn bộ Blob hoặc iframe để sửa lỗi giao diện |
| Nghe tiếp | Cache bài/vị trí gần nhất trên thiết bị trong `music.js` | Không biến thành đồng bộ toàn bộ lịch sử; không autoplay không có thao tác người dùng |
| Lời bài hát | `music-lyrics-core.js`, `music-lyrics-ui.js`, `music-transcript.js` | Giữ LRC/SRT/JSON timestamp, read-only người nghe và quyền chủ kho |
| AI transcript | Route `/music-transcript`, flag `MUSIC_TRANSCRIPT_ENABLED=false` trong config repo | Đang tắt; không tự bật lại. Script thủ công vẫn được dùng |
| File cũ trên máy | `legacy-music-cleanup.js`, storage cleanup | Không tự xóa dữ liệu người dùng còn giữ chỉ vì bỏ tính năng cũ |

Chú ý các hàm `mountCloudAudio`, `syncBackgroundPlayer`, `syncMediaSession`, `requestLinkPlayback`: trước khi sửa phải đọc consumer, test native AAC và route lifecycle. Không dùng silent keepalive/iframe giả để tuyên bố hỗ trợ khóa màn hình. Mô phỏng `document.hidden` không chứng minh phát nền trên iPhone thật.

## 6. Giọng đọc và tài nguyên lớn

`voice-catalog.json` hiện chỉ cung cấp gói Kokoro Nam Yunjian. Model/voice tải theo yêu cầu, kiểm bytes/hash, dùng local worker/IndexedDB; không nhét model khoảng 94 MiB của lần cài đầu vào PWA cache mặc định. `voice-manager.js`, store, pack worker và model transport chịu trách nhiệm tải/khởi tạo/đổi giọng an toàn.

Giữ gói đang chạy cho tới khi gói thay thế tải/kiểm tra thành công. Không thay bằng gói nhỏ hơn nếu chưa chứng minh chất lượng và runtime tương thích. Các notice giấy phép và provenance phải giữ. Công cụ chuẩn bị Huayan lịch sử không phải quy trình tạo catalog Yunjian hiện tại; không chạy mù các script tái dựng.

Chín file cũ đã bị xóa qua PR217, gồm `index_mobile.html` và tám demo giọng khác. Không phục hồi chỉ để làm một script lịch sử chạy được nếu chưa có yêu cầu thay đổi giọng.

## 7. Backend, AI và triển khai: ba đường độc lập

| Đường | Cấu hình / đầu vào | Quy tắc |
|---|---|---|
| Web/PWA | GitHub Pages từ repository, `app-version.json` | Merge không đồng nghĩa đã kiểm tra web live; xác minh artifact/live version |
| AI/voice Worker | `server/wrangler.jsonc` → `translator-worker-bundled.mjs`; nguồn `translator-worker.mjs` và module server | Build bundle đúng nguồn, kiểm tra chênh lệch với live trước deploy |
| Kho nhạc R2 | `server/music/wrangler-cloud.jsonc` → `cloud-worker.mjs` | Bucket/bindings/quyền riêng; không dùng config pilot thay thế |

`server/music/wrangler.jsonc` là pilot có D1 placeholder, không phải config kho R2 hiện tại. `firebase.json` triển khai Firestore rules riêng, không phải lệnh cập nhật frontend.

AI frontend lấy endpoint từ `translation-config.json`. Các route gồm `/translate`, `/ask`, `/lesson-ask`, `/reading-next`, `/ocr`, `/dictionary-lookup`, `/dictionary-translate`, `/study-plan-review`, `/handwriting-recognize`, `/handwriting-samples`, role/admin và `/voice-precache`. Mỗi route có payload, quota và validator riêng; đọc handler trước khi thêm field/chuyển model.

Vai trò/quota do server xác nhận: admin cố định, VIP và người dùng thường. Không cho client tự khai role để vượt quota. Giữ tách nhà cung cấp theo role/feature, ngân sách, chống spam, ngày Việt Nam, key cooldown và Durable Object `AI_CONTROL`. Secrets đặt bằng cơ chế secret của môi trường; không commit `.env`, token Firebase, cookies YouTube hay API key.

Phân loại lỗi: caller400 cần sửa request; model-access/404 cần kiểm tra model/quyền; auth401/403 cần sửa phiên/quyền; quota429 giữ Retry-After/cooldown; transient503 chỉ retry có giới hạn. Không retry vô hạn, không xóa cooldown để ép chạy, không âm thầm chuyển provider trái chính sách. Luồng voice không được coi là text fallback thông thường.

**Cảnh báo đã có trong dự án:** source Worker voice live từng có bản vá độc lập chưa đồng nhất bundle GitHub. Trước deploy phải lấy/đối chiếu source và bindings live bằng công cụ được phép, lập diff và giữ voice patches. Không deploy canonical bundle đè lên live chỉ vì bài test local đạt. `docs/ai/TASK_STATE.md` ghi bối cảnh, không bảo đảm trạng thái live hôm nay.

Các lệnh dưới chỉ dùng sau khi xác minh đúng đích và được phép deploy:

```sh
node tools/build-worker-bundle.cjs
node --test server/*.test.mjs
npx wrangler deploy --config server/wrangler.jsonc
# Hoặc chỉ kho nhạc, khi yêu cầu thuộc kho nhạc:
npx wrangler deploy --config server/music/wrangler-cloud.jsonc
```

Không chạy cả hai deploy theo thói quen. Apps Script trong `tools/voice-cache-apps-script/` là pipeline riêng. Không bật Auto50, trigger, cron hay gửi báo cáo/mail chỉ vì sửa app; người dùng đã yêu cầu dừng auto.

## 8. Web sang iOS/Android: chuẩn hiện tại

“Chuyển sang điện thoại” hiện là phục vụ HTTPS + responsive + manifest + service worker, rồi người dùng cài PWA bằng chức năng của trình duyệt. Không đổi đuôi HTML thành IPA/APK. Chức năng/thao tác cài và quyền phụ thuộc trình duyệt/OS; kiểm tra trên thiết bị thật thay vì chỉ user-agent.

- `manifest.webmanifest`: `id`, `start_url`, `scope` dùng `./`, display standalone. Giữ toàn bộ cây `/hsk/` khi host ở subpath; kiểm tra relative URL, worker/importScripts, fonts, fetch và icons.
- iOS: kiểm tra cả Safari tab và PWA màn hình chính; safe-area trên/dưới, notch khi xoay ngang, bàn phím và viewport khi mở chat. Input phải tránh kích hoạt zoom ngoài ý muốn; nút tối thiểu khoảng44px, chữ không sát biên.
- Android: kiểm tra Chrome tab/PWA, nút Back, bàn phím, viewport và lifecycle khi ra nền. Không suy ra Android đúng chỉ từ Safari hoặc ngược lại.
- Audio cần gesture thật; sau reload có thể hiển thị trạng thái nghe tiếp nhưng không được giả định tự phát thành công. MediaSession điều khiển không thay thế giấy phép playback của OS.
- Push: `push.js`, `push-config.json`, `OneSignalSDKWorker.js`, workflow nhắc ôn. Giữ scope và worker integration hiện có; không đăng ký worker cạnh tranh chiếm scope.
- Nếu sau này yêu cầu APK/IPA bằng wrapper: đó là dự án mới cần đánh giá riêng (origin, CORS/Firebase redirect, storage migration, native audio/push, ký/phát hành). Không tự thêm wrapper vào nhiệm vụ UI; không hứa WebView mặc nhiên giải quyết âm thanh nền.

### Hiệu năng và animation

Không tắt mọi animation để che lỗi. Giữ `prefers-reduced-motion`; ưu tiên opacity/transform khi phù hợp. Gom touchmove/scroll bằng requestAnimationFrame, đọc geometry rồi ghi style theo batch; tránh forced layout để reset animation. Không thêm translateZ/will-change toàn trang vì có thể đổi containing block của fixed/sticky và tăng bộ nhớ.

MutationObserver phải có scope và thao tác idempotent: không gán lại hidden/text/class vô ích gây vòng cập nhật. Đồng hồ nhạc không quét toàn app. Hủy/kiểm tra callback khi document đã đóng. Tránh blur nhiều lớp hoặc ảnh full-size quá lớn trong animation mà chưa đo. Test Chromium touch viewport là kiểm tra hành vi, không phải số FPS Safari/iPhone thật.

## 9. PWA, nội dung và quy chuẩn phát hành

Bộ tạo danh mục phát hiện tài nguyên bắt buộc trùng với đường dẫn chuyển hướng trong `_redirects`. URL cũ `/hoc-hsk-cung-ai` tiếp tục dẫn về trang chủ, và trình cài PWA xác minh nội dung tại `index.html`.

Trang chủ public dùng `index.html`. Các nút vào học, URL khởi chạy PWA và bản xem trước giao diện dùng `app-hoc-hsk.html` (Cloudflare Pages hiển thị `/app-hoc-hsk`). Service worker phân tuyến và lưu cả hai tài liệu cùng phạm vi. PWA cũ mở trang gốc ở chế độ standalone sẽ vào app và giữ đường dẫn bài học.

Nguồn danh mục: `tools/pwa-assets.json`, aliases URL cũ và `tools/pwa_assets.py`. `app-version.json`, `offline-worker.js`, `offline.js`, `OneSignalSDKWorker.js` phải đồng bộ qua công cụ, không sửa hash bằng tay. Dữ liệu derived (Drive/audio/ảnh) có chính sách chọn lọc, không cache toàn corpus bừa bãi.

Sau sửa frontend/config/nội dung hoặc xóa file frontend cũ, trước commit:

```sh
python tools/prepare-pwa-release.py --note "Mô tả ngắn bằng tiếng Việt"
# Tính năng lớn dùng thêm --bump minor; sửa/cải tiến nhỏ dùng patch mặc định.
git add app-version.json offline.js offline-worker.js OneSignalSDKWorker.js
```

Giữ major hiện tại trừ khi chủ dự án chỉ định. Số patch của bản công khai mới chỉ dùng .1–.9; sau .9 tăng minor và quay về .1. Chỉnh rất nhỏ dùng `--keep-release`. Nếu chủ dự án chỉ định phiên bản, dùng `--release X.Y.Z`. Nhãn `Bản X.Y.Z (Nội dung cập nhật)`. Sau commit chạy release guard với base; kiểm tra trên diff đã commit, vì chỉ nhìn working tree/staged có thể bỏ sót việc cần tăng bản. Tài liệu thuần không tăng bản; backend-only không tải lại PWA.

Không làm mới toàn cache, không activate/reload cưỡng bức giữa bài làm hoặc lúc phát nhạc. Test cập nhật có cache cũ, offline reload, reuse asset/hash và giữ tiến độ. Post-merge phải xác nhận GitHub Pages đã có manifest/version và asset đúng; “merged”, “deployed”, “verified trên iPhone” là ba trạng thái khác nhau.

## 10. Bộ kiểm tra trước PR và merge

Chạy HTTP server ở root (`python -m http.server 8765`), không kiểm tra bằng file://. Node/Python cần đúng phiên bản theo workflow. Playwright/jsdom là dependency của test, không phải lý do tạo frontend npm build. Khi đặt dependency ngoài repo, trỏ `NODE_PATH`; có thể đặt `CHROME_EXECUTABLE` tới Chrome đã cài. Native AAC cần trình duyệt có codec thực; không mock audio rồi tuyên bố test nền thật.

Tối thiểu theo AGENTS:

```sh
python tools/check-feature-preservation.py --base origin/main
node tools/check-feature-runtime.cjs
python tools/check-pwa-release.py --base origin/main
```

| Sửa gì | Các bài kiểm tra liên quan (chọn đúng phạm vi) |
|---|---|
| Trang chủ/mobile/CSS | check-home-overview-ui, check-mobile-ux-ui, check-redesign-ui, check-studio-ui, check-design-tokens |
| Loading/async | check-ai-loading-ui + lỗi/abort/đổi tài khoản |
| Audio/nhạc | check-music-background-ui, check-music-queue-motion-ui, check-music-menu-ui, check-music-ios-layout, check-music-startup-ui |
| Voice | check-yunjian-only, check-chinese-voices-ui, check-yunjian-model-transport; test model thật nếu đổi runtime/model |
| Chuyển module/URL | check-module-loading-ui, check-pwa-relocation-ui, gzip lỗi/no-api và subpath `/hsk/` |
| Storage/auth | check-storage-cleanup-ui, check-storage-migration-ui, check-backup-relocation-ui + core/server liên quan |
| Server | `node --test server/*.test.mjs`; mock provider đúng scope, không tiêu API thật |

Tên ngắn trong bảng là file `tools/<tên>.cjs`. Tập đầy đủ xem `.github/workflows/feature-preservation.yml`, `studio-ui.yml`, `pwa-release-guard.yml`, `mobile-dock.yml`.

Nếu CI đỏ: đọc job log và lần lỗi đầu, tái hiện, phân biệt lỗi app với giả định test cũ. Đổi test để phản ánh hành vi mới khi đã được yêu cầu, đồng thời giữ/chứng minh guard tương đương; không xóa assert/contract, skip/force thao tác để che nút không dùng được. Ví dụ: chọn nút theo vai trò/selector chức năng, không dùng “button đầu tiên” khi thêm nút mới vào hero.

Xóa tính năng đã được bảo vệ cần PR phê duyệt riêng trong `tools/approved-feature-removals.json`, merged trước PR code. Xóa file dư không đồng nghĩa được phép xóa tính năng. Không tự sửa danh mục để cho phép việc xóa mà chủ dự án chưa duyệt.

## 11. Quy trình làm việc mẫu cho AI tiếp theo

1. Ghi lại commit base, phạm vi yêu cầu, file đích và chức năng phải giữ.
2. Đọc entry → handler → state/storage → server của đúng luồng; dùng `rg` thay vì đọc toàn repo.
3. Tạo nhánh/worktree; sửa nhỏ; giữ IDs/public API; nếu thêm async phải có hủy và chống phản hồi cũ.
4. Chạy bài test hẹp và xem screenshot. Test cả320/390/1440, sáng/tối, portrait/landscape nếu sửa layout; thử đổi route, reload, dữ liệu cũ và lỗi mạng theo phạm vi.
5. Chuẩn bị PWA nếu có client change; commit; chạy guard so với `origin/main`. Không lẫn secrets hoặc thay đổi của người khác.
6. Mở PR mô tả vấn đề → hành vi mới → test và giới hạn. Đọc CI; sửa lỗi liên quan; không tự merge/deploy ngoài quyền đã cấp.
7. Khi được phép merge: kiểm tra SHA head, CI và conflict; dùng expected head để không merge nhầm thay đổi mới. Không force-push `main`.
8. Báo cáo rõ đã sửa gì, kiểm tra nào đạt, PR/commit, đã merge/deploy chưa và thiết bị thật đã kiểm tra chưa. Cập nhật ghi chú liên quan khi cơ chế thay đổi.

### Trước khi rời tác vụ

- Không mất bài đang học, nhạc đang phát hoặc tiến độ đã lưu.
- Không ghi scope của người cũ sau khi đổi tài khoản.
- Không bỏ fallback dữ liệu/worker aliases vì thấy file giống nhau.
- Không đổi quyền/quota/model hoặc bật auto khi yêu cầu chỉ sửa giao diện.
- Không coi checklist này thay thế việc đọc code và kiểm tra thực tế.

## 12. Sổ kết nối máy chủ, URL và dịch vụ ngoài

Các địa chỉ dưới lấy từ code/config ở commit đối chiếu, **không phải kết quả health-check live**. HTTPS URL công khai không phải secret. Tuy nhiên tuyệt đối không chép token, cookies, khóa quản trị hoặc nội dung secret vào tài liệu. Nếu đổi URL phải tìm cả consumer gián tiếp, runner, CORS và PWA; không chỉ sửa một dòng frontend.

| Kết nối / URL | File chứa điểm cắm | Luồng và lưu ý khi đổi |
|---|---|---|
| `https://trungxemcode.github.io/hsk/` | Origin trong cấu hình server; relative URLs trong frontend | Web/PWA; `/hsk/` là subpath cần giữ ở service worker và mọi asset. Origin CORS là `https://trungxemcode.github.io`, không kèm `/hsk/` |
| `https://hsk-vietnamese-translator.trung-hsk668.workers.dev/translate` | `translation-config.json` | Điểm vào AI/dịch; module có thể dựng route khác từ cùng origin. Đối chiếu handler từng route ở mục7, giữ auth/payload |
| `https://hsk-music-library.trung-hsk668.workers.dev` | `music-config.json.cloudEndpoint` **và** hằng `BASE` trong `tools/music-import-runner.py` | Kho R2 và queue import. Khi chuyển Worker phải sửa cả app lẫn runner; giữ OIDC, origins và bucket |
| `https://generativelanguage.googleapis.com/v1beta/models/…` | `server/gemini-keys.mjs`, `translator-worker.mjs`, `voice-tts.mjs`, các service AI | Worker gọi Gemini; model/method quyết định theo feature. API key chỉ tồn tại server; không gọi trực tiếp từ frontend để né quota |

Hỏi đáp AI dùng mức Thấp (Gemini 3.1 Flash-Lite), Trung bình (3.5 Flash) hoặc Cao (3.8 Flash) khi dùng API mặc định. Worker xác minh VIP/Admin trước khi cho gọi hai mức trên Thấp và giữ đúng model khi xoay key. API riêng tiếp tục dùng model đã cấu hình. Với Muse AI dùng cookie, mỗi lượt chat dùng một phiên WebSocket riêng. Nếu máy chủ từ chối mở phiên do mã xác thực hoặc lỗi tạm thời, Worker lấy phiên mới và thử thêm một lần trước khi gửi câu hỏi.

| `https://api.xkiro.com/v1/chat/completions` | `server/ai-backup.mjs` | Provider text phụ/role thường theo flags; secret phía Worker. Không tráo sang route speech/vision khi chưa có adapter tương thích |
| Firebase project `hsk-flashcards-44631`, auth domain `hsk-flashcards-44631.firebaseapp.com` | `account-config.json`; SDK trong `src/modules/account/account.js` | Auth và Firestore theo cùng project. Đổi project cần kế hoạch chuyển tài khoản/dữ liệu/rules, không sửa UID chủ kho để test |
| `https://www.gstatic.com/firebasejs/13.0.0/…` | `account.js` | SDK Firebase tải ngoài. Nâng version cần test auth/sync/backup, không coi là asset nội bộ |
| `https://identitytoolkit.googleapis.com/v1/accounts:lookup` | `server/music/worker.mjs` và consumer xác thực server | Kiểm tra ID token bằng API key đúng project; client tự nhận admin không có giá trị |
| `https://oauth2.googleapis.com/tokeninfo` | `server/voice-tts.mjs` | Xác minh danh tính cho luồng voice; không đưa query chứa token vào log |
| `https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js` | `push.js`, `push-config.json` | Web Push; appId/safariWebId là cấu hình công khai. Giữ worker integration và quyền opt-in; secret gửi push chỉ phía dịch vụ/workflow |
| `https://huggingface.co/…` | `src/modules/speech/voice-catalog.json`, `handwriting-neural-config.json` | Tải model/voice pinned revision, bytes/SHA. URL mới phải kiểm file/model thật, không chỉ HTTP200 |
| `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/…` | `handwriting-neural-config.json` | Runtime/module/WASM viết tay; version và hash phải khớp nhau |
| `https://www.youtube.com/oembed?format=json&url=…` | `server/music/import-jobs.mjs` | Metadata import, không phải endpoint audio stream |
| YouTube links / `https://i.ytimg.com/vi/…` | Music core/UI/import | Link nguồn và artwork không chứng minh audio có trong R2. Không dùng link expire/IP-bound làm URL lưu lâu dài |
| `https://token.actions.githubusercontent.com` và `/.well-known/jwks` | `server/music/import-jobs.mjs` | Xác minh GitHub Actions OIDC, không phải API cho trình duyệt. Giữ ràng buộc repository/workflow/run và lease |

### Xuất bản bài SEO

Admin duyệt bài ở Phòng Duyệt Bài. Worker lưu trạng thái trên R2, rồi GitHub Actions định kỳ đọc hàng đợi, dựng trang HTML và mở PR. Nếu có PR xuất bản đang mở, lượt đồng bộ giữ lại bài mới trong hàng đợi để xử lý ở lượt sau. Việc deploy Worker từ main và việc xuất bản bài là hai workflow riêng.

Worker ưu tiên model OpenRouter miễn phí khi viết bài. Hai vòng kiểm duyệt thử xKiro nếu đã cấu hình, sau đó thử OpenRouter. Workers AI là phương án dự phòng cho cả hai luồng. Cổng MCP và luồng viết tự động chọn số mục theo nội dung. Hội đồng kiểm duyệt đánh giá chiều sâu và ví dụ đối chiếu. Điểm kỹ thuật kiểm tra dữ liệu và thẻ SEO.

### API kho nhạc: gắn đúng loại caller

Base là `music-config.json.cloudEndpoint` (runner dùng hằng riêng nêu trên). Đọc handler để lấy schema/thông báo lỗi hiện tại, không sao chép payload cũ từ tài liệu.

| Route | Caller | Mục đích |
|---|---|---|
| `GET /api/library` | Người nghe | Danh mục nhạc public, phân trang |
| `GET/HEAD /audio/{sha256.mp3 hoặc sha256.m4a}` | Native audio | Phát/seek bằng Range, ETag; object phải được publish |
| `/api/tracks/{id}/lyrics` | Người nghe | Đọc script đã công khai; method cụ thể theo handler |
| `/api/admin/tracks/{id}/lyrics` | Chủ kho xác thực | Quản lý script; không mở quyền ghi cho người nghe |
| `POST /api/admin/upload` | Chủ kho | Tải file nhập kho |
| `POST /api/admin/tracks/{id}/delete` | Chủ kho | Xóa bài được xác nhận; không xóa cả bucket |
| `POST /api/admin/imports/metadata` | Chủ kho | Tra metadata chuẩn bị nhập YouTube |
| `POST /api/admin/imports`, `GET /api/admin/imports/{jobId}` | Chủ kho | Gửi job/đọc trạng thái |
| `POST /api/runner/claim` | GitHub Actions OIDC | Nhận job có lease |
| `/api/runner/jobs/{jobId}/upload` hoặc `/fail` | Runner nhận job | Nộp audio/trạng thái; method/payload và runId phải đúng handler |

Workflow `.github/workflows/music-import.yml` có lịch `2-57/5 * * * *` và workflow_dispatch, concurrency dùng chung. Runner dùng yt-dlp/FFmpeg trong GitHub Actions; cookie lấy từ secret `YTB_Cookies`, không lưu trong source/artifact/log. Lịch có thể trễ; không giả định luôn chạy đúng phút. Không tạo thêm cron trên máy/VPS để chạy song song và giành cùng job.

### VPS, kiến trúc cũ và các đường chưa được chứng minh

Trong `music-config.json` hiện **không có endpoint VPS/yt-dlp/Piped/Cobalt để frontend phát nhạc**. Không có dự án native/wrapper hoặc resolver/VPS deployment tương ứng trong cây nguồn hiện tại. Tài liệu cũ từng nhắc AWS/Oracle/Hugging Face Spaces, Invidious và các proxy; đó không phải bằng chứng chúng còn được app gọi. Luồng tải YouTube hiện tại là GitHub Actions nhập R2, không phải gọi VPS từ điện thoại.

Không có IP/SSH host/user/private key VPS được xác minh trong tài liệu này. Muốn thay đổi máy chủ ngoài repository: xác minh cấu hình đang live qua công cụ được phép hoặc hỏi chủ dự án; không đoán IP/port, không dò máy chủ. Không gỡ tài nguyên ngoài chỉ vì không thấy URL trong Git: dịch vụ có thể được nối qua secret, DNS, binding hoặc triển khai riêng.

Apps Script/Drive/Sheets của pipeline voice là một hệ thống riêng; địa chỉ triển khai, Sheet ID, folder ID và trigger live không thể suy ra chỉ từ code app. Xác minh đúng dự án Script/Worker và trạng thái auto trước thao tác; giữ quyết định dừng auto. Tài liệu không tự chứa credential truy cập các hệ thống đó.

### Khi sửa một đường kết nối

1. Xác định owner: browser, Worker, GitHub runner, Apps Script hay service worker. Chỉ đổi đúng tầng.
2. Ghi method, route, auth, CORS, binding/secret, schema, timeout và dữ liệu bị ảnh hưởng; tìm mọi consumer bằng `rg`.
3. Thử lỗi auth, URL không hợp lệ, mạng chậm/đứt và phản hồi sai schema. Với audio thử HEAD/Range/seek và phát nền; với model kiểm bytes/hash/runtime.
4. Đổi URL có kiểm soát, giữ rollback; client config đổi phải bump PWA. Server secret/binding đổi không tự làm frontend nhận endpoint mới.
5. Sau triển khai xác nhận request thực tế từ tab/PWA tới đúng server và đúng phiên bản. Chỉ báo “đã live/đã kiểm tra” nếu có bằng chứng tương ứng.

Karaoke: chỉ dùng mốc chữ từ dữ liệu căn audio, không chia đều thời gian trong câu. Pinyin ưu tiên script; thiếu thì chuyển bằng vendor/pinyin-pro trên máy. Không gọi AI, không đổi cue hoặc audio lifecycle.

Căn nhạc Groq: Worker kho nhạc gọi Groq bằng secret GROQ_API_KEY; bật MUSIC_GROQ_ENABLED=true. Route admin POST /api/admin/tracks/{id}/align chỉ nhận duration, audio/script lấy từ R2. Nháp lưu riêng lyrics-drafts/{id}/groq.json, không thay script đang phát. Chỉ xuất bản sau khi chủ kho nghe duyệt. Không chia timestamp cụm thành từng chữ đều nhau. Lỗi Groq không tác động AI chat/voice/phát nhạc. Triển khai bằng server/music/wrangler-cloud.jsonc, không ghi đè Worker dịch/voice. Karaoke chỉ dùng timestamp riêng, không chia đều khoảng câu.

Hàng đợi Groq: sau khi audio và script chuẩn lưu trên R2, script mới chưa có timestamp chữ tự xếp hàng. Cron mỗi phút xử lý một bài; không cần mở máy hay app. Worker giữ khóa toàn cục, chờ 429 và retry lỗi tạm thời có giới hạn. API alignment-job xem trạng thái, suffix /cancel để hủy bài. Nháp vẫn cần duyệt trước khi xuất bản.

Karaoke: chỉ sáng từng chữ khi có mốc riêng (JSON characters hoặc Enhanced LRC); không chia đều thời gian. Script chỉ có mốc câu thì theo câu. Mốc phải căn đúng bản audio trong kho; mốc của bản thu khác không tự khớp. Pinyin ưu tiên script; thiếu thì chuyển bằng vendor/pinyin-pro trên máy. Không gọi AI, không đổi cue hoặc audio lifecycle.

Nhập lô có batchId do chủ kho tạo: job có referenceKind (hanzi/pinyin/asr), referenceLines và duration. Sau upload, Worker lưu nguồn chưa có mốc vào lyrics-sources/{id}.json riêng, rồi xếp hàng Groq. Pinyin được phục hồi chữ Trung bằng qwen/qwen3.8-27b và kiểm tra âm; không đạt thì giữ để sửa. Không có nguồn lời thì chỉ tạo bản ASR chưa duyệt. Timestamp luôn lấy từ audio thật. Lô được chủ kho cho phép công khai có thể xuất bản bản nháp mới khi coverage >=94%, đủ mốc dòng và timeline hợp lệ; ghi reviewed=false, không ghi đè script đã có. Giới hạn backend Groq 12 MiB/480s. Nguồn thường và nút căn thủ công vẫn chỉ lưu nháp riêng. Tác vụ lỗi tải phải xem trạng thái; không báo đủ bài khi mới xếp hàng.

Fallback nhập được chủ kho cho phép khi GitHub bị nguồn từ chối: Wrangler đưa audio vào batch-audio/{jobId}.m4a và manifest riêng vào batch-staging/{jobId}.json (id 32 hex, audioSha256, batchId, duration, metadata và nguồn lời). Cron kiểm tra SHA-256/ftyp/kích thước, xuất bản tối đa một audio/lượt, không ghi đè metadata bài cũ hoặc bài ẩn. Ghi state/trackId/alignment vào manifest rồi xóa audio tạm khi thành công; lỗi giữ để kiểm tra. Đây là đường quản trị R2 riêng, không có endpoint công khai. Máy tải chỉ cần chạy đến khi upload xong; sau đó nhập/căn chạy trên cloud.

Phục hồi pinyin dùng Qwen preview chỉ cho bản nhập riêng có kiểm tra âm; nếu provider/model hoặc chất lượng không đạt thì không xuất bản. Ưu tiên lời Trung từ nguồn nhạc liên kết, đối chiếu với pinyin mô tả, trước khi dùng phục hồi AI.

Nếu thiếu hoàn toàn word timestamp cho một dòng, chỉ dùng mốc segment ASR quan sát được khi âm khớp >=94%, độ dài gần tương đương, đúng khoảng thời gian giữa hai dòng và segment chưa dùng cho dòng khác. Dòng này không có highlight từng chữ; không tự chia đều. Candidate chữ Trung đã qua kiểm âm được cache riêng theo audio/source ETag để retry căn không gọi model tạo lời lại.

Thiếu hoàn toàn mốc một dòng: một bài được thử ASR thêm tối đa một lượt với ngữ cảnh dòng thiếu (cùng audio R2, temperature 0.2). Chỉ thay word/segment timestamp nằm trong khoảng hở giữa hai mốc quan sát được; giữ nguyên mọi mốc bên ngoài. Cache repairAttempted để không gọi lại tốn phí khi vẫn thiếu. 429 vẫn chờ chung, không xoay key để né quota. Không đạt ngưỡng xuất bản thì giữ nháp, trả cần kiểm tra thay vì báo đã hoàn tất.

Nhận dạng lại bằng đoạn ngắn: tools/music_audio_chunks.py tạo M4A riêng cho ASR (60s, bước 50s), đóng gói header JSON và bytes vào audio-chunks/{audioId}.bin trên R2 riêng. Không thay audio phát. Worker đọc range, kiểm parent id/SHA-256, dùng tối đa 2 đoạn/bài, cộng đúng start của đoạn vào timestamp Groq; chỉ thay mốc trong khoảng hở quan sát được. Cache chunkRepairs để không lặp phí. tools/stage-music-batch.py chuẩn bị archive trước khi xếp hàng; stage-music-chunks.py bổ sung cho lô cũ. Xóa bài cũng xóa archive và nguồn lời riêng.

Các mốc ASR mới trong một clip có thể sửa cả mốc câu lân cận bị gán nhầm trong clip; giữ nguyên mốc ngoài clip. Cache chiến lược full-clip-v1, tối đa 2 clip/chiến lược, không lặp mãi. Phục hồi pinyin giữ nguyên dòng tiếng Anh, phân biệt ü/v đúng, chỉ thử sửa những dòng lệch âm một lượt. Candidate được lưu trước khi chờ quota để lần sau tiếp tục phần sửa ngắn, không tạo lại toàn bài.

Collapsed neighboring ASR anchors expand only the clip search region by 25s on each side; lyric timestamps still come exclusively from observed Groq output.

Pinyin restoration sends at most 12 line IDs per request and checkpoints each part; quota retries resume missing parts without regenerating completed lines.

LRC fallback for owner-authorized batches: private lyrics-lrc-sources/{id}.json holds candidate lyrics with source/audio ETags. Worker uses it only after 422/413 alignment failure, never on 429. Requires canonical phonetics >=98%, at least 8 independent ASR anchors, >=50% of cues, >=75% temporal span, an anchor in each third, bounded offset/deviation/tempo drift. Calibrates a single measured global intro offset (at most 30s) from independent matching ASR anchors, with no tempo stretching; line-follow only, no invented character times. Conditional publication preserves existing scripts. Source/audio changes reject stale candidates. Ordinary/manual alignment remains private. Deletion removes private candidates too.

Local repair fallback: see docs/ai/LOCAL_MUSIC_ALIGNMENT.md and tools/align-music-local.py. CPU inference requires the owner machine to stay awake; it is separate from the durable Groq Worker queue. Two model sizes produce private alignment evidence for the same verified audio/transcript; server/music/forced-alignment-proof.mjs rejects incomplete, low-confidence or inconsistent results. Only corroborated real character onsets can highlight individually; all other accepted cues remain line-follow. Never claim acoustic/manual verification from passing software tests alone.


Kho nhạc tự cập nhật: khi màn nghe nhạc đang mở và có mạng, client làm mới metadata sau khi trở lại foreground, khi nhận online và tối đa mỗi phút. Chặn yêu cầu nền trùng nhau và trong 30 giây sau một lần thành công. Không polling khi app bị ẩn. lyricsRevision thay đổi làm tải lại lời, giữ audio và mặt lời đang mở; đang chọn chữ thì trì hoãn thay nội dung để bảo toàn tra cứu. Lỗi mạng giữ danh sách hiện có. Mốc từng chữ vẫn chỉ đọc từ dữ liệu đã căn audio, không tự chia thời gian theo độ dài câu.

### Hiển thị karaoke khi thiếu mốc chữ
`music-lyrics.css` giữ màu trung tính cho câu chỉ có mốc dòng (`data-timing=line`). Chỉ `.music-timed-char.is-sung` trong câu có `characters` được tô sáng theo thời gian audio. Không nội suy đều hoặc tô trắng cả câu thay cho mốc từng chữ. Kiểm thử: `tools/check-music-karaoke-ui.cjs` (390/844/1440, tua tiến/lùi, pinyin giữ nguyên).

Khi chọn bài mới có `characters`, tự mở mặt lời/karaoke. Giữ nút quay về ảnh bìa; cập nhật script của cùng bài không ép mở lại nếu người dùng đang xem bìa. Phạm vi căn chữ: toàn bộ 51 bài hiện có, gồm 50 Moah và Bích Thượng Quan cũ. Chỉ hoàn tất khi dữ liệu mốc từng chữ của toàn bộ lời được kiểm chứng; mốc dòng không được tính là hoàn tất.

### Tra cứu lời nhạc và đồng hồ karaoke
Music UI vẫn giữ `music-<trackId>` làm ngữ cảnh giao diện. Khi gửi hỏi đáp, `transportContext` chọn nhánh `open-dictionary` đã được backend hỗ trợ, giữ `sourceId`, `scope:music`, từ được chọn, pinyin và ngữ cảnh lời tối đa 600 ký tự. Không áp dụng prompt bài học HSK1 cho nhạc. Cache 32 câu trả lời chỉ trong bộ nhớ, theo UID/ngữ cảnh/lịch sử và xóa khi đổi tài khoản. Đồng hồ karaoke đọc currentTime thật; RAF chỉ chạy khi audio đang phát và mặt lời đang mở/hiện trên trang. Tính vị trí cuộn được gom một frame, không đổi nguồn audio hay mốc hát.

## Bộ chỉnh giao diện toàn app local (3.22.2 candidate)
Mở Chinh-giao-dien.cmd (Python 3.10+) để dùng tools/serve-home-designer.py trên loopback cổng 8788. Công cụ riêng không được nạp bởi app/PWA thông thường. Bộ chọn có 44 trang/trạng thái: học, luyện, đề thi, tra cứu/dịch, nhạc, tài khoản, cửa sổ và thanh điều hướng. Admin chỉ xem khung, không giả lập quyền hay truy cập dữ liệu.
Cấu hình schema 2 giữ nháp PC/mobile riêng từng trang, chọn trực tiếp, tìm tên thành phần và Undo/Redo. bridge.js mở màn thật và nhận diện phần tử; scope từng trang và thuộc tính CSS do schema cố định. Selector nhập vào bị giới hạn; không nhận HTML/JS hoặc selector thoát root. Thứ tự khối dùng CSS, không remount DOM; cửa sổ/player/thanh điều hướng giữ thứ tự cố định. Nháp schema 1 được nâng cấp; nhập nháp Home cũ giữ các trang khác.
Nút Lưu vào dự án có xác nhận, chỉ cập nhật home-design.json/CSS, một link đánh dấu trong index.html và đăng ký CSS vào danh mục PWA. Không push/merge tự động; phải kiểm tra layout và chuẩn bị bản PWA trước PR. Preview tách theo cổng, tắt tài khoản/push/kết nối ngoài; không dùng làm app học chính. Hướng dẫn: docs/HOME_DESIGNER.md. Kiểm tra: check-home-designer-core.cjs, test_home_designer.py, check-home-designer-ui.cjs và check-site-designer-ui.cjs.

## Hai link chỉnh UX/UI online (3.23.2 candidate)
Bản phát hành vẫn ở GitHub Pages; editor riêng chạy Cloudflare Worker hsk-ui-designer, bundle chỉ gồm tài nguyên public đã liệt kê. Không phục vụ mã server, cấu hình riêng hay thư mục Git. Preview có origin khác bản phát hành, tắt account/push/SW và chặn mạng ngoài; dữ liệu học thật không bị trộn với nháp.
Editor đăng nhập Firebase email/password trực tiếp; server dùng accounts:lookup và UID chủ app trước mỗi lần ghi. Mỗi thay đổi hợp lệ tự đồng bộ sau 1,2 giây, tuần tự hóa request. JSON/CSS whitelist dùng Core chung; không nhận JS/HTML hoặc selector thoát root. Chỉ ghi khóa R2 ui-design/current-v2.json trong bucket hiện có, CAS bằng ETag và revision chống tab cũ ghi đè. Bản nháp từng tab còn trên máy; xung đột dừng tự ghi và có nút tải nháp để đối chiếu. Không có mật khẩu/token trong dữ liệu xuất bản.
site-design-live.js đọc endpoint public CSS/revision trong site-design-config.json, cập nhật style riêng tối đa mỗi 15 giây khi trang hiện/online, trở lại foreground thì kiểm tra ngay; không reload hay khởi tạo lại module/audio. Mất mạng giữ CSS cuối đã lưu trên origin app, không ghi vào tiến độ học. Config rỗng không đổi bố cục mặc định. Thay đổi giao diện do chủ app thực hiện được phép xuất bản tự động theo yêu cầu hai-link; code mới vẫn qua PR/CI/PWA.
Kiểm thử: server/design-worker.test.mjs và tools/check-cloud-designer-ui.cjs. Đóng gói editor bằng tools/pack-design-editor.py rồi deploy riêng server/design/wrangler.jsonc; không deploy đè Worker nhạc/AI/voice.

Chỉ bật đồng bộ ở publicOrigins của bản phát hành; localhost/test server giữ layout mặc định. Bài test cloud riêng cấp publicOrigins cho origin fixture để kiểm tra luồng thật, tránh CSS chủ app thay đổi ngoài CI ảnh hưởng các test layout mặc định.

### Object tools trong bộ chỉnh (3.23.3)
Kéo trực tiếp object hoặc tay nắm ✥ để thay X/Y; kéo cạnh/góc đổi width/height. X/Y dùng translate riêng, giữ luồng và không ghi đè transform của app; inline text được chuyển inline-block khi cần. Một gesture chỉ ghi một lịch sử/auto-publish khi thả, pointercancel/Escape trả về nháp trước đó; Shift khóa trục và phím mũi tên hỗ trợ 1/10px. Không remount DOM hay gỡ handler.
Schema whitelist thêm Position/top/right/bottom/left/z-index, kích thước, viền/bo góc/màu HEX hoặc theme, animation có sẵn và transition. Animation chỉ dùng keyframe cố định đã đưa trong schema, có trigger xuất hiện/hover/nhấn giữ, duration/delay/easing/lặp/chiều/fill/pause. Hiệu ứng ghép X/Y/scale/rotate và reset custom property theo target để không nhận nhầm offset của cha. Prefers-reduced-motion hạn chế animation/transition của các target được chỉnh. Nút Xem thử chỉ phát lại trong editor, không thay config.
Core JS và Python xuất CSS giống nhau; cloud Worker vẫn xác thực chủ app, CAS revision và không nhận JS/HTML/CSS thô. Nháp schema 1/2 cũ giữ nguyên giá trị mặc định khi không dùng thuộc tính mới. Bố cục app PC/mobile mặc định không đổi. Kiểm thử tools/check-designer-objects-ui.cjs và luồng publish trong check-cloud-designer-ui.cjs.

### Bổ sung ôn luyện từ kho đề và giải thích dùng chung
`exam-expansion.js` bổ sung 5.481 câu đọc từ snapshot `study4-tests-data.json.gz`: chỉ nhập câu có nội dung chữ, lựa chọn và đáp án xác định, không có ảnh phụ thuộc; giữ mã đề/câu và bỏ trùng. Dạng `sourceReading` dùng cơ chế chấm/lưu hiện hữu.
`tools/build-exam-shared-registry.cjs` tạo fingerprint toàn bộ lesson và câu hỏi giải thích chuẩn cho kho bổ sung. Worker chỉ cho phép dùng chung giữa tài khoản khi fingerprint trùng danh mục công khai, không có ảnh và lịch sử. Nội dung sửa, câu hỏi thêm và payload ngoài danh mục không được dùng chung. Cache hit hiện được trả trước bước trừ quota trong translator-worker. Thứ tự lựa chọn khác cần fingerprint khác; trường hợp chưa đăng ký tiếp tục gọi AI. Cần deploy Worker sau merge để bật cơ chế mới.

### Trang công cụ học trên PC
`src/modules/shell/feature-page.js` giữ API open/close hiện có, hiển thị Học viết và Đánh giá trình độ trong workspace ở chiều rộng từ 721px. Điện thoại tiếp tục dùng native modal và mobile focus hiện có. Đổi trang dừng animation/âm thanh theo lifecycle cũ; bài đánh giá đã trả lời vẫn lưu draft. Đổi breakpoint khi đang mở chuyển hình thức hiển thị và giữ phiên học. Không đổi Học rảnh tay hay hộp thoại phụ.

### Tìm từ khi quên chữ
Tra cứu và So sánh có `word-recovery` trong open-dictionary.js. Dùng endpoint dictionary-lookup hiện có, giữ auth/quota; pinyin không thanh/số thanh/âm Việt + nghĩa mô tả, chọn ứng viên rồi so sánh đúng hai từ đã xác nhận. Sửa đầu vào hủy kết quả cũ; ngữ cảnh giữ gợi ý trước trong phiên, không ghi tiến độ/SRS. Worker và bundled phải triển khai cùng prompt mới; cache revision đổi để không tái dùng câu trả lời cũ.

### Sửa câu tiếng Trung

Công cụ mở trình biên tập độc lập với bảng gợi ý. Khi người học bấm **Kiểm tra bằng AI**, ứng dụng gửi tối đa 500 ký tự qua chế độ `sentence-editor` của Worker. Yêu cầu dùng đăng nhập, mạng và quota hiện có. Sửa bản nháp, đổi tài khoản hoặc rời màn hủy yêu cầu đang chạy. Kết quả được đối chiếu với bản nháp trước khi hiển thị và áp dụng. Người học có thể tìm trong bài, bỏ qua hoặc áp dụng từng gợi ý và hoàn tác tối đa 20 lần trong phiên.

### Thẻ chỉnh sửa AI

`sentence-review-core.js` chuẩn hóa đầu ra AI thành vị trí UTF-16, đoạn gốc, đoạn thay thế và lý do. Worker và frontend dùng chung helper. Nếu provider trả đoạn sửa có nhãn rõ, helper đối chiếu với bản nháp bằng LCS giới hạn 500 ký tự để tạo các chỉnh sửa. Đoạn nhận xét không có vị trí hoặc bản sửa rõ ràng báo cần kiểm tra lại. Thao tác chèn và xóa dùng chung cơ chế áp dụng/hoàn tác. Worker dùng schema riêng cho thẻ Sửa câu. App ghi nhà cung cấp từ phản hồi và chỉ ghi tên model khi có dữ liệu. Tiêu đề hoặc lời giải thích từ phản hồi cũ không được dùng làm nội dung thay thế.

### Tra cứu → Vẽ chữ (5.8.1)
Khi mở khung vẽ, handwriting.js kiểm tra gói 28 MB đã lưu trừ khi người dùng tắt. Chỉ nút Tải / bật mới cho phép tải. Khi mô hình sẵn sàng, chỉ chạy lại lượt cục bộ còn hiệu lực. Trạng thái nằm trong tiêu đề Tùy chọn. Mẫu chữ và quyền riêng tư được nhóm riêng.

### Ví dụ học và ôn HSK 1–6
`src/modules/practice/hsk3-examples.js` lọc theo độ dài và cấp từ trong kho HSK, dùng danh sách duyệt riêng cho HSK 3, bổ sung câu ngắn kèm pinyin và nghĩa Việt. `app.js` dùng danh sách này cho thẻ học, SRS, bài học và trò chơi. `referencePractice` giữ nguyên dữ liệu tra cứu. Nếu thiếu câu phù hợp, SRS chuyển sang ôn từ. Khi thêm từ, chạy `node --test server/hsk3-examples.test.mjs` để kiểm tra độ phủ và khả năng ghép câu.

### PR thuần dữ liệu
Nhánh nội bộ `data-only/*` dùng bộ phân loại `tools/data_only.py` trong workflow data-scope. Chỉ nội dung JSON cho phép, tệp khai báo hằng dữ liệu, bản nén tương ứng và cập nhật phiên bản PWA tự sinh mới đủ điều kiện bỏ qua bộ test trước merge. Bản hỗn hợp và nhánh khác chạy đủ kiểm thử. Giữ kiểm tra phát hành và xác minh web sau merge.
