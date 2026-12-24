# EduVault — Product Requirements Document (PRD)

## 1. Product Overview
**EduVault** is a full-stack academic study vault and exam-preparation web platform built for university engineering students (currently tailored for **RGPV — Rajiv Gandhi Proudyogiki Vishwavidyalaya**, **B.Tech**, **CSE Semesters 1–8** across 32 subjects and 5 units per subject). It organizes study materials into four core categories per subject:
1. **Handwritten Notes** (unit-wise PDFs for `UNIT I` through `UNIT V`)
2. **Previous Year Question Papers (PYQ)** (year-tagged PDFs)
3. **Official Syllabus** (subject-level PDF)
4. **Unit-Wise Important Topics** (high-yield / repeated exam question guides)

---

## 2. Target Users & Roles

| Role | Access Method | Core Capabilities |
| :--- | :--- | :--- |
| **Guest Visitor** | Click *"Explore as Guest"* on Home (`/`) | Browse universities, courses, branches, semesters, subjects, and resource metadata; prompted with `GuestSignInModal` when opening/downloading gated PDFs or bookmarking. |
| **Authenticated Student** | Google Sign-In (`Firebase Auth`) | Full access to paginated PDF notes/PYQ/syllabus/important viewers, PDF downloads, cross-device MongoDB-synced bookmarks, 6 UI themes, profile preferences, and personal feedback review CRUD. |
| **Admin** | Google Sign-In with verified email in `ADMIN_EMAILS` / `ADMIN_EMAIL` | Access `/admin` dashboard to upload (multipart PDF/image/doc or external HTTP URL), edit, publish/hide, and delete materials, plus view paginated user feedback & rating analytics. |

---

## 3. Functional Requirements

### 3.1 Authentication & Session Lifecycle
- **Google OAuth via Firebase:** Supports `signInWithPopup` with automatic fallback to `signInWithRedirect` if popups are blocked (`prompt: "select_account"`).
- **Fixed 7-Day Session Policy:** Users remain signed in across browser restarts for **7 days** (`SESSION_DURATION_DAYS = 7`). After 7 days from their last Google sign-in (`lastSignInTime` / `auth_time`), both frontend (`AuthContext`) and backend (`requireAuth`) enforce automatic logout and prompt Google re-login.
- **Guest Action Continuity:** If a guest clicks a unit note or resource and signs in via `GuestSignInModal`, `sessionStorage` (`eduvault_pending_guest_action`) resumes that specific action immediately after login.
- **Clean Re-Entry Routing:** Opening the site root (`/`) while signed in redirects to `/dashboard` (without trapping users on previously visited deep `/courses/.../resources` URLs across sessions).

### 3.2 Curriculum Hierarchy & Search
- **Drill-Down Navigation:** University (`RGPV`) → Course (`B.Tech`) → Branch (`CSE` active; `Other Branches` / `IT` / `ECE` marked upcoming) → Semester (`1–8`) → Subject (`BT-101`..`CS-804`) → Resource Type → Unit (`UNIT I–V` for Handwritten Notes).
- **Instant Client Search:** Every level includes search filtering by code, title, topics, or subtitle.

### 3.3 Paginated PDF Viewer & Resource Lists
- **Chunked Equal-Part PDF Viewing:** Large PDFs (e.g., 100+ pages) are never loaded all at once. `PaginatedPdfViewer` uses `pdfjs-dist` (`disableAutoFetch: true`) and HTTP `Range` requests to split documents into equal parts of **10 pages/part** (default) or **20 pages/part** (user-toggleable).
- **Viewer Controls:** `Prev Part` / `Next Part`, desktop range pills / mobile dropdown (`Part X (Pages A–B)`), zoom controls (`75%–200%`), *Open in New Tab*, *Download PDF* (blob download with `ik-attachment=true` fallback), and inline Bookmark toggle.
- **List Pagination:** PYQ and Unit-Wise Important modals paginate at `10` items per page; Admin materials list paginates via backend `page`/`limit` query params (`limit=10` in UI, max `100` on API).

### 3.4 Bookmarks, Preferences & Feedback
- **Bookmarks:** User-scoped (`eduvault_bookmarks_<uid>`) in `localStorage` and synced to MongoDB (`/api/bookmarks`). Supports filtering (`All`, `Notes`, `PYQ`, `Important`, `Syllabus`), preview modal, download, and bulk clear.
- **Settings & Themes:** Display name + academic defaults (`university`, `course`, `branch`, `semester`) and **6 interface themes** (`light`, `dark`, `cosmic-gold`, `emerald-sage`, `ocean-cyan`, `crimson-velvet`) synced to MongoDB `User.preferences`.
- **Feedback & Ratings:** Authenticated students can submit, edit, and delete **1 review per user** (1–5 star rating + minimum 5-character comment).

### 3.5 Admin Content Management
- **Material Upload & Editing:** Supports ImageKit multipart upload (PDF, JPEG, PNG, WebP, DOC, DOCX up to `50 MB`) or external `http(s)` `fileUrl`, plus metadata editing, `isPublished` visibility toggle, view/download counters, and permanent deletion (including ImageKit cleanup).
- **Feedback Moderation View:** Paginated table of all student reviews with total count and average rating aggregation.

---

## 4. Non-Functional Requirements
- **Security:** `helmet` headers, origin-allowlisted CORS, `express-rate-limit` (`300` requests / `15` min on `/api`), Firebase Admin ID token verification, SSRF-safe HTTP(S) URL checks, and regex escaping for MongoDB queries.
- **Mobile Responsiveness:** Dedicated mobile header drawer, `MobileBottomNav`, mobile part `<select>` dropdowns, and `90dvh` modals.
- **Hosting & Reliability:** Designed for Vercel (frontend) + Render (backend) + MongoDB Atlas + ImageKit CDN, including a 10-minute `/health` keep-alive pinger in production and disk-buffered Multer uploads to avoid RAM spikes.
