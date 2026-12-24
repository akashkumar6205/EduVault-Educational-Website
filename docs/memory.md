# EduVault — Project Memory, Technical Decisions & Gotchas

This file records verified architectural decisions, resolved bugs, and environment gotchas discovered across the EduVault codebase.

---

## 1. Key Technical Decisions

### 1.1 PDF Pagination via `pdfjs-dist/legacy/build/pdf.mjs` + HTTP Range Requests
- **Decision:** Replaced `<iframe src={pdfUrl}>` in `Unit.jsx` and `Resources.jsx` with `PaginatedPdfViewer.jsx` backed by `pdfjs-dist` (`^6.5.438`) using `disableAutoFetch: true`, `rangeChunkSize: 65536`, and `10` or `20` page equal parts.
- **Why legacy build + lazy `import()`:** `pdfjs-dist`'s default `build/pdf.mjs` uses ES2025/2026 features (`Iterator.prototype.join`, `Map.prototype.getOrInsertComputed`, `Uint8Array.prototype.toBase64`) that crash at module load in older/mobile browsers. Switching to `pdfjs-dist/legacy/build/pdf.mjs` + `pdf.worker.min.mjs?url` inside a lazy `loadPdfJs()` promise keeps startup fast, includes browser polyfills, and splits PDF.js out of the main `index.js` bundle.
- **Why `GET /api/materials/:id/stream` exists:** If a third-party PDF URL lacks CORS headers for `fetch`/`Range`, `PaginatedPdfViewer` automatically falls back to the backend stream endpoint (which forwards `Range` headers and exposes `Accept-Ranges`, `Content-Range`, and `Content-Length` via CORS), and falls back to `<iframe>` if PDF.js still cannot load.

### 1.2 `PDFDocumentProxy` Cleanup Bug (`doc.destroy is not a function`)
- **Resolved Issue:** Closing the PDF modal (`✕`) previously threw `TypeError: doc.destroy is not a function` in `PaginatedPdfViewer` cleanup, crashing the React tree to a blank white screen until refresh.
- **Root Cause & Rule:** In `pdfjs-dist@6.5.438`, `PDFDocumentProxy` (`doc`) has no `.destroy()` method—only `PDFDocumentLoadingTask` (`activeTask = pdfjsLib.getDocument(...)`) exposes `.destroy()`. Cleanup must only invoke `activeTask.destroy()` safely.

### 1.3 Mobile/Re-Open Route Hijacking (`eduvault_current_path`)
- **Resolved Issue:** Reopening `/` after closing a mobile/desktop browser tab kept redirecting signed-in users back into `/dashboard/courses/.../resources`.
- **Root Cause & Rule:** `App.jsx` previously persisted every visited path to `localStorage` (`eduvault_current_path`) and redirected `/` via `getSavedRoute()`. Removing that persistence and clearing legacy `eduvault_current_path` / `eduvault_current_view` keys on mount ensures `/` always opens `/dashboard` while `F5` refreshes on a deep URL still stay on that URL.

### 1.4 Fixed 7-Day Session Expiry Using `lastSignInTime` & `auth_time`
- **Decision:** Firebase ID tokens refresh every hour automatically, so token `exp` alone cannot enforce a multi-day login limit. Instead:
  - Frontend (`sessionPolicy.js` + `AuthContext.jsx`) checks `user.metadata.lastSignInTime` (with `localStorage` fallback `eduvault_session_started_at`).
  - Backend (`auth.middleware.js`) checks `decoded.auth_time` against `SESSION_MAX_AGE_SECONDS = 604800` (`7 days`) and returns `401` with `code: "SESSION_EXPIRED"`, which `services/api.js` turns into an `eduvault_session_expired` window event.

### 1.5 Server Resource Protection on Free-Tier Hosting (Render)
- **Disk-Backed Multer Uploads (`upload.middleware.js`):** Streams uploads up to `50 MB` to `os.tmpdir()/eduvault-uploads` instead of memory buffers to prevent OOM crashes, always unlinking temp files after ImageKit upload.
- **Keep-Alive Pinger (`keepAlive.js`):** Automatically pings `/health` every `10` minutes in production (`RENDER_EXTERNAL_URL` or `KEEP_ALIVE_URL`) to prevent idle spin-down.

---

## 2. Known Quirks & Repo Notes
- **Admin Email Configuration:** `ADMIN_EMAILS` / `ADMIN_EMAIL` in `backend/.env` must be set to real Gmail/Google addresses; placeholder strings (`your-admin-email@gmail.com`, `admin@example.com`) are explicitly ignored by `adminAccess.js`.
- **Windows `oxlint` Binding:** Running `npm run lint` (`oxlint`) in `frontend/` on Windows currently fails if `@oxlint/binding-win32-x64-msvc` / `@oxlint/binding-wasm32-wasi` native bindings are missing in `node_modules`; use `npm run build` (`vite build`) to verify frontend bundling.
- **Legacy / Stub Files Present:**
  - `frontend/src/components/Review.jsx` is an unused stub (`<div>Review</div>`).
  - `frontend/public/icons.svg` is an unused Vite starter SVG sprite.
  - Root `README.md` still describes the original boilerplate structure rather than the full EduVault application (see `docs/` for current documentation).
