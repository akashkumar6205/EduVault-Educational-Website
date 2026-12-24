# EduVault — Development Phases & Roadmap

## Phase 1: Foundation & Curriculum Modeling (Completed)
- **Backend Bootstrap:** Express server (`server.js`, `app.js`), MongoDB connection (`db.js`), `/health` & `/api/health` readiness endpoint, and production 10-minute `keepAlive.js` scheduler.
- **RGPV Curriculum Modeling:** `Subject` schema (`code`, `semester`, `units[]`), `curriculumData.js`, and `seedCurriculum.js` covering **32 B.Tech CSE subjects across Semesters 1–8** (5 units per subject).
- **Curriculum API:** `/api/curriculum` endpoints for universities, courses, branches, and subject lookup/search.

---

## Phase 2: Landing Experience, Google Auth & Drill-Down Navigation (Completed)
- **Landing Page:** `Home.jsx`, `Feature.jsx`, `How_it_work.jsx`, `About.jsx` with dark library hero, feature highlights, zigzag study steps, and FAQ accordion.
- **Firebase Google Authentication:** `AuthContext.jsx` with `signInWithPopup` + automatic `signInWithRedirect` fallback and `GuestSignInModal.jsx` for guest-to-student conversion (`sessionStorage` action resumption).
- **Multi-Level Academic Navigation:** `App.jsx` routing (`React Router 7`), `Dashboard.jsx` → `courses.jsx` → `Branch.jsx` → `Semester.jsx` → `Subject.jsx` → `Resources.jsx` → `Unit.jsx`, backed by `AppHeader.jsx`, `AppSidebar.jsx`, and `MobileBottomNav.jsx`.

---

## Phase 3: Study Materials, Storage, Bookmarks, Themes & Feedback (Completed)
- **Material Management & Storage:** `Material` schema + `material.controller.js` + ImageKit SDK integration (`imagekit.js`, `imagekit.controller.js`) + `downloadHelper.js`.
- **Bookmark Synchronization:** `Bookmark` model, `/api/bookmarks` endpoints, and `bookmarkStorage.js` syncing user-scoped `localStorage` bookmarks with MongoDB.
- **6-Theme Customization & Profile:** `ThemeContext.jsx` + `Settings.jsx` + `User` model (`light`, `dark`, `cosmic-gold`, `emerald-sage`, `ocean-cyan`, `crimson-velvet`) synced to MongoDB `User.preferences`.
- **Feedback System:** `Feedback` model + `Feedback.jsx` enforcing 1 review per user with full create/edit/delete support.

---

## Phase 4: Admin Portal & Production Security Hardening (Completed)
- **Admin Dashboard (`Admin.jsx`):** Tabbed admin workspace for uploading/editing/publishing/hiding/deleting materials (multipart upload or URL) and viewing paginated student feedback & rating averages.
- **Security Hardening:** Firebase Admin cryptographic ID token verification (`firebaseAdmin.js`, `auth.middleware.js`), `ADMIN_EMAILS` email allowlist (`adminAccess.js`), `helmet`, origin-allowlisted CORS, `express-rate-limit` (`300` req / `15` min), regex escaping, URL protocol validation, and OS temp disk Multer uploads (`50 MB` limit).
- **Progressive Loading UX:** `ViewerLoader.jsx` (`useLoadingProgress` 1-to-100 progress bar) for material list fetches and document modals.

---

## Phase 5: Branding, Navigation Polish, Chunked PDF Viewing & Session Governance (Completed)
- **Branding & Splash Screen:** Custom shield+book+keyhole vector `favicon.svg` and pre-React + auth-loading `EduVault` white splash screen (`index.html`, `App.jsx`).
- **Navigation Bugfix:** Removed persistent `eduvault_current_path` `localStorage` hijacking so reopening `/` always lands cleanly on `/dashboard`.
- **Paginated PDF Notes Viewer:** Added `PaginatedPdfViewer.jsx`, `pdfPagination.js`, `pdfjs-dist` (`legacy` build + lazy dynamic import), `10 / 20` pages-per-part switching, list pagination (`10` items/page in PYQ/Important modal), and backend `GET /api/materials/:id/stream` HTTP `Range` proxy.
- **Fixed 7-Day Auto-Logout:** Added `sessionPolicy.js`, `AuthContext.jsx` timer/visibility/event enforcement, `api.js` `401 SESSION_EXPIRED` interceptor, and backend `decoded.auth_time` enforcement (`7 days` / `604800s`).

---

## Phase 6: Planned / Upcoming Expansion
- **Additional Engineering Branches:** Enable `IT`, `ECE`, and other branches currently marked *"Coming Soon"* (`isAvailable: false`) in `Branch.jsx` and `curriculum.controller.js`, along with corresponding `Subject` seeds.
- **Multi-University & Multi-Course Expansion:** Support universities beyond `RGPV` and courses beyond `B.Tech` via dynamic curriculum seeding.
- **Test & Lint Modernization:** Add automated frontend component/integration tests (e.g., Vitest + Playwright) and restore `oxlint` / CI linting across Windows & Linux environments.
