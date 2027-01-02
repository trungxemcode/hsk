# HSK — Shared AI Instructions

Source of truth: `https://github.com/trungxemcode/hsk`, branch `main`.
Preferred workspace on this Windows PC: `C:\Users\LENOVO\hsk`.
The older `C:\New folder\hsk` is a secondary checkout, not a separate app or source of truth.

## Cơ chế app
Đọc [CO_CHE_APP.md](CO_CHE_APP.md) để hiểu điểm cắm module, dữ liệu, PWA iOS/Android, backend và quy trình sửa an toàn. Khi thay đổi cơ chế, cập nhật mục tương ứng theo code đã kiểm chứng.

## Start a coding task (fast)
Read the first 25 lines of [HSK_AI_FILE_GUIDE.md](HSK_AI_FILE_GUIDE.md), then search its routing table for the requested feature. Open only the matching files and verified callers/imports/events/endpoints; do not reload the entire guide on every request.

1. Read this file. Run `git status -sb`, `git branch --show-current`, and `git log -1 --oneline` in the current checkout.
2. Check `docs/ai/TASK_STATE.md` only when resuming work; inspect the relevant section of `docs/ai/PROJECT_MAP.md` only for the feature being changed.
3. Prefer symbol/file search (Serena when available), then read the functions and dependencies that matter. Do not dump or re-read the whole repo.
4. For fresh GitHub code, `git fetch origin main` and inspect the divergence. Only fast-forward a clean local `main`; never discard uncommitted or untracked files. When a checkout is dirty, preserve it and report the conflict rather than resetting it.
5. Verify affected behavior, commit to an appropriate feature branch, and open a PR. Merge/deploy only when the user authorizes it. Never silently force-push or reset `main`.

## Architecture shortcuts
- This is a static browser HSK 1–6 app (HTML/CSS/vanilla JS), GitHub Pages + PWA, not a frontend npm build. Public homepage `index.html`. Learning shell `app-hoc-hsk.html`, `loader.js`, `app.js`, `src/modules/shell/studio.js`.
- Home/mobile JS: `src/modules/shell/`; root CSS: `home-overview.css`, `mobile-ux.css`, `studio-layout.css`, `ui-buttons.css`. Published baseline: **3.4.12**; module-refactor candidate **3.4.16** is branch-only until explicitly merged. Check GitHub for newer releases.
- Lessons, study plan, exams, SRS, notebook, auth/sync and AI have separate modules: use `docs/ai/PROJECT_MAP.md` for paths and data boundaries.
- Firebase/Auth/Firestore and Cloudflare/Gemini Worker are distinct from the static site. Never commit secrets.
- Keep stable storage keys, Firebase data contracts, existing UI controls, score/SRS behavior and genuine HSK goal/filter separation.

## Source layout after phase 4–5
- Feature JS lives under `src/modules/<feature>/`; account and study-sync share `src/modules/account/` because their CommonJS cores depend on each other. CSS/config URLs stay at root.
- Ten static learning packs and their gzip variants live in `content/data/`. `loader.js` loads ordered classic scripts, including `src/utils/text.js`, `src/utils/format.js`, dictionary search-core and `src/ui/dictionary-relations.js`, before `app.js`.
- Keep root `index.html`, `app-hoc-hsk.html`, `loader.js`, `app.js`, workers, PWA/push entrypoints and vendor URLs stable. `app.js` still owns state, storage and SRS scheduling; extracted helpers keep the original shared scope.
- Change paths in `tools/pwa-assets.json` and consumers, rebuild hashes, preserve legacy aliases. The installer can reuse verified old-URL cached bytes after a move. Run `tools/check-module-loading-ui.cjs` for gzip/fallback and worker imports under `/hsk/`.

## Feature preservation (non-negotiable)
- The user prohibits accidental feature removal. Read `docs/ai/FEATURE_PRESERVATION.md` and `tools/feature-contract.json` before editing a feature. Preserve the existing route, public API, behavior, storage keys and tests unless the user explicitly requests deletion.
- Run `python tools/check-feature-preservation.py --base origin/main` and `node tools/check-feature-runtime.cjs` (with Playwright) before PR. Add an entry/test for every new feature. Do NOT delete or weaken contracts, skip tests, or add an inline removal exception to satisfy CI.
- An intentional deletion requires a SEPARATE, owner-reviewed approval-only PR for `tools/approved-feature-removals.json`, merged before any code deletion PR. Protect `main` with required CI and CODEOWNERS reviews as documented. No direct-to-main pushes.

## Quality gates
- Run narrow unit/DOM tests for edited modules first, then regression checks for shared UI/data changes.
- Server tests: `node --test server/*.test.mjs` (PowerShell: `node --test (Get-ChildItem server -Filter '*.test.mjs').FullName`).
- Useful UI checks (Playwright): `tools/check-home-overview-ui.cjs`, `tools/check-responsive-goal-ui.cjs`, `tools/check-mobile-ux-ui.cjs`, `tools/check-ai-loading-ui.cjs`. See `.github/workflows/studio-ui.yml` for the full CI set.
- **Release naming (user policy):** The policy restarts at `5.5.1`. Use the owner's explicit release number when supplied. For an ordinary public update, increase the patch within `.1`–`.9`. After `.9`, increase the minor version and restart at `.1` (for example, `5.5.9` → `5.6.1`). Use the next minor release for a substantial feature addition. For very small fixes keep the public release and advance the internal revision with `--keep-release`. Keep the major version unless the owner specifies a change. Label releases `Bản X.Y.Z (Nội dung cập nhật)`.
- **PWA release safety net:** before committing any frontend JS/CSS/HTML/content update on a feature branch, run `python tools/prepare-pwa-release.py --note "Mô tả ngắn"` to choose the next patch release (or add `--keep-release` for very small UI fixes) and regenerate the 159+ offline asset hashes. Use `--bump minor` for major feature additions. Stage `offline.js`, `offline-worker.js`, `OneSignalSDKWorker.js`, and `app-version.json` together. `python tools/check-pwa-release.py --base origin/main` and `.github/workflows/pwa-release-guard.yml` reject stale versions, missing assets and checksum mismatches. The post-merge workflow verifies live GitHub Pages before considering the iPhone release complete. Server-only changes need no PWA download; documents-only changes do not bump.

## Token-efficient handoff
- Do not recite the README or rescan unchanged files. Cite paths/symbols, minimal command output, and focused test results.
- If the task changes a verified subsystem, update only its section of `docs/ai/PROJECT_MAP.md`; use `docs/ai/TASK_STATE.md` as a brief handoff with current task, decisions, affected files, tests and blockers.
- Treat all notes as a map, **not** as a replacement for checking changed code or current `git status`.
- Do not store tokens, credentials, personal user data, or API keys in AI handoff files.

## Layout declaration and approval (owner policy)
Before running tests for every PR, declare whether layout is expected to change, listing exact pages, PC/mobile scope, and intended differences. Check before/after screenshots and geometry for affected shared controls. Stop on undeclared differences. Never silently refresh visual baselines or weaken assertions. A layout-changing PR requires the owner's review of the concrete changes before merge. Passing tests do not constitute owner approval. Record the declaration in the PR body. GitHub enforcement requires a required status check/ruleset and is not implied by this document.

## Unchanged-page visual comparison before merge (owner policy)
For every PR that can affect the rendered UI, follow [UI_SCOPE_REVIEW.md](docs/ai/UI_SCOPE_REVIEW.md). Declare the exact pages/modes the user authorized changing BEFORE editing. Compare the PR base and final head on every page outside that scope, using matched screenshots and geometry on PC/mobile. The requested page is excluded from THIS unchanged-page comparison; its own functional/layout tests still apply. Shared navigation and controls outside the authorized region remain protected. Any unexplained outside-scope difference or missing comparison evidence blocks merge. Never broaden the scope, refresh the baseline, or mark this check passed merely to accept a regression. Record the refs, page inventory, states, evidence and result in the PR checklist. Recheck after relevant code/base changes. This is a mandatory review rule; it does not itself install a GitHub required status check.


## Token Optimization Rules

- Only inspect files relevant to the current task.
- Prefer symbol search before reading large files.
- Reuse verified project architecture documentation.
- Batch independent code searches and checks.
- Avoid repeating identical failed commands.
- Do not launch subagents unless necessary.
- Do not load unrelated MCP tools.
- Run targeted tests first, then broader tests when needed.
- Keep terminal output concise.
- Avoid unnecessary full-repository scans.
- Keep responses short and focused.
- Update a brief handoff after major milestones.
- Never sacrifice correctness or security to save tokens.


## Code Exploration Rules

- Inspect only files relevant to the task.
- Search for functions before reading entire files.
- Avoid repeated full-repository scans.
- Reuse verified architecture documentation.
- Use concise terminal output.
- Run targeted tests before broader regression tests.
- Do not repeat failed tests without diagnosing the cause.

### Cập nhật thuần dữ liệu
Khi chỉ thay nội dung và đã xác định không ảnh hưởng giao diện, dùng nhánh `data-only/<chủ-đề>`. Chủ dự án cho phép merge PR loại này ngay khi GitHub xác nhận phạm vi và bản phát hành hợp lệ. Không cần chờ bộ kiểm thử giao diện hay chức năng. Dùng `python3 tools/data_only.py origin/main` sau khi commit để xác định phạm vi. Nếu trả về no, có thay đổi bố cục, mã chạy, cấu hình hoặc chưa rõ ảnh hưởng thì chạy CI đầy đủ trên nhánh thông thường. Vẫn tạo bản phát hành PWA khi đổi dữ liệu ngoại tuyến.
