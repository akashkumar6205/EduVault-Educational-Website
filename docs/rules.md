# EduVault — Engineering, Security & Operational Rules

## 1. Authentication & Session Governance Rules
1. **Cryptographic Token Verification (`backend/src/middlewares/auth.middleware.js`):**
   - `requireAuth` and `optionalAuth` MUST verify Firebase ID tokens using `verifyFirebaseIdToken(token)` (Firebase Admin SDK). Unverified JWT payload decoding is disabled.
   - Header-based dev fallback (`x-user-id`) is ONLY permitted when BOTH `NODE_ENV === "development"` AND `ALLOW_DEV_AUTH === "true"`. Never enable `ALLOW_DEV_AUTH` in production.
2. **Fixed 7-Day Auto-Logout Policy:**
   - **Frontend (`sessionPolicy.js`, `AuthContext.jsx`, `api.js`):** Maximum session duration is **7 days** (`SESSION_DURATION_DAYS = 7` / `604,800,000` ms) measured from `user.metadata.lastSignInTime` (fallback `eduvault_session_started_at` in `localStorage`). Expiration is checked on `onAuthStateChanged`, scheduled via `setTimeout`, re-checked on window `focus` / `visibilitychange`, and triggered on `401` responses with `code: "SESSION_EXPIRED"`.
   - **Backend (`auth.middleware.js`):** `SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60` (`604800`s) is checked against `decoded.auth_time` on every `requireAuth` and `optionalAuth` call. Expired sessions return `401` with `code: "SESSION_EXPIRED"`.
3. **Strict Admin Access Control (`requireAdmin` & `adminAccess.js`):**
   - Admin access requires `req.user.tokenVerified === true`, `req.user.emailVerified === true`, and the normalized email matching `ADMIN_EMAILS` / `ADMIN_EMAIL` (ignoring placeholder values like `your-admin-email@gmail.com` or `admin@example.com`).
   - Backend `user.controller.js` derives `role: "admin"` dynamically from this allowlist rather than trusting client payloads.

---

## 2. API, Upload & Network Security Rules
1. **HTTP Security & Rate Limiting (`backend/src/app.js`):**
   - `app.set("trust proxy", 1)` for accurate client IP detection behind Render/Vercel proxies.
   - `helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })` applied globally.
   - Strict CORS allowlist in production (`CLIENT_URL`, `ALLOWED_ORIGINS`, Vercel deployment URL); `exposedHeaders` includes `Accept-Ranges`, `Content-Range`, `Content-Length`, `Content-Type` so PDF.js range reads work cross-origin.
   - `express-rate-limit` limits `/api/*` (except `/health`) to `300` requests per `15` minutes per IP.
   - JSON/URL-encoded body size capped at `1mb`.
2. **URL & Query Sanitization:**
   - All external `fileUrl` inputs and `streamMaterialPdf` upstream targets MUST pass `validateHttpUrl` (`http:` or `https:` only).
   - Frontend components (`Unit.jsx`, `Resources.jsx`, `Bookmark.jsx`, `Admin.jsx`) MUST validate URLs with `isSafeHttpUrl` before rendering or calling `window.open`.
   - All user search strings passed to MongoDB `$regex` MUST be escaped with `escapeRegex`.
   - Route `:id` parameters MUST be validated with `mongoose.Types.ObjectId.isValid` before querying.
3. **File Upload Rules (`upload.middleware.js` & `material.controller.js`):**
   - Multer streams files to OS temp directory (`os.tmpdir()/eduvault-uploads`) instead of RAM, enforcing a `50 MB` limit and MIME allowlist (`pdf`, `jpeg`, `jpg`, `png`, `webp`, `doc`, `docx`).
   - Temporary files MUST always be cleaned up via `cleanupTempFile(req.file?.path)` in `finally` / error paths.
   - Replacing or deleting a material MUST safely delete the superseded ImageKit asset (`deleteImageKitFileSafely`).

---

## 3. Client State, Routing & Data Integrity Rules
1. **Clean Re-Entry Navigation (`frontend/src/App.jsx`):**
   - Do **not** persist deep application routes (`eduvault_current_path` / `eduvault_current_view`) in `localStorage`. On initial mount and sign-out, clear legacy keys so reopening `/` while signed in always lands cleanly on `/dashboard`, while in-page refreshes (`F5`) preserve the active URL and `?sem=&subject=` query params.
2. **PDF Viewer Resource Management (`PaginatedPdfViewer.jsx` & `pdfPagination.js`):**
   - Always use `pdfjs-dist/legacy/build/pdf.mjs` via lazy dynamic `import()` so standard/mobile browsers have full ES polyfills and `Resources` / `Unit` pages never fail on startup.
   - Load PDFs with `disableAutoFetch: true` in `10` or `20` page equal parts and render pages lazily via `IntersectionObserver`.
   - On cleanup, cancel active `renderTask`s and call `activeTask.destroy()` (never call `.destroy()` on `PDFDocumentProxy`, which does not define it).
3. **User-Scoped Client Storage & Business Constraints:**
   - Bookmarks in `localStorage` MUST be scoped by UID (`eduvault_bookmarks_<uid>`) and strip legacy `SAMPLE_IDS`. Bulk sync caps at `200` bookmarks (`MAX_SYNC_BOOKMARKS`).
   - Feedback enforces **1 review per user** (unique `userId` index in `Feedback.js`, `409` on duplicate `POST`, ownership check `{ _id: id, userId }` on `PUT` and `DELETE`).
   - Preferences (`university`, `course`, `branch`, `semester` `1–8`, `theme`) MUST be sanitized server-side in `user.controller.js`.
