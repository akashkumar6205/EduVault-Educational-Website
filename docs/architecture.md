# EduVault — System Architecture

## 1. High-Level Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (React 19 + Vite 8 + Tailwind CSS — Vercel)"]
        UI["Pages & Components\n(Home, Dashboard, Courses..Unit, Bookmark, Settings, Feedback, Admin)"]
        AuthCtx["AuthContext + sessionPolicy\n(Firebase Web SDK + 7-day auto-logout)"]
        ThemeCtx["ThemeContext\n(6 themes via data-theme & localStorage)"]
        PdfViewer["PaginatedPdfViewer\n(pdfjs-dist legacy + 10/20 page chunks)"]
        ApiClient["Axios Client (services/api.js)\n(ID Token + 401 SESSION_EXPIRED interceptor)"]
    end

    subgraph Server["Backend (Node.js + Express 4 — Render)"]
        Middleware["Security & Middlewares\n(helmet, cors, morgan, rateLimit, requireAuth, requireAdmin, multer)"]
        Controllers["Controllers\n(user, curriculum, material, bookmark, feedback, imagekit, health)"]
        KeepAlive["keepAlive.js\n(10-min self-ping to /health)"]
    end

    subgraph External["External Services & Persistence"]
        Mongo["MongoDB (Mongoose 8)\nUsers, Subjects, Materials, Bookmarks, Feedbacks"]
        Firebase["Firebase Auth & Admin SDK\nGoogle OAuth + Token Verification"]
        ImageKit["ImageKit CDN\nPDF/File Storage & Range Serving"]
    end

    UI --> AuthCtx
    UI --> ThemeCtx
    UI --> PdfViewer
    UI --> ApiClient
    AuthCtx <-->|"Popup / Redirect OAuth"| Firebase
    ApiClient <-->|"REST + Bearer JWT"| Middleware
    PdfViewer -->|"HTTP Range (206)"| ImageKit
    PdfViewer -.->|"CORS Fallback (/api/materials/:id/stream)"| Middleware
    Middleware --> Controllers
    Controllers <--> Mongo
    Controllers <-->|"verifyIdToken()"| Firebase
    Controllers <-->|"upload / deleteFile"| ImageKit
    KeepAlive -->|"GET /health"| Server
```

---

## 2. Repository Directory Structure

```text
notes/
├── docs/                                   # Project documentation (PRD, architecture, APIs, design, rules, phase, memory)
├── package.json                            # Root convenience scripts (dev:backend, dev:frontend, start:backend, build:frontend)
├── backend/
│   ├── .env.example                        # Backend environment variable template
│   ├── package.json                        # Express, Mongoose, Firebase Admin, ImageKit, Multer, Helmet, Rate Limit
│   └── src/
│       ├── app.js                          # Express app setup, security middlewares, CORS, rate limiting, error handler
│       ├── server.js                       # Env loading, MongoDB connection, HTTP server, graceful shutdown, keep-alive
│       ├── config/
│       │   ├── db.js                       # Mongoose connection (connectDB)
│       │   ├── firebaseAdmin.js            # Firebase Admin singleton & verifyFirebaseIdToken
│       │   └── imagekit.js                 # Lazy ImageKit SDK singleton (getImageKitInstance)
│       ├── controllers/
│       │   ├── bookmark.controller.js      # User bookmarks CRUD & bulk sync
│       │   ├── curriculum.controller.js    # Universities, courses, branches, subjects queries
│       │   ├── feedback.controller.js      # 1-per-user feedback CRUD & admin feedback aggregation
│       │   ├── health.controller.js        # /health & /api/health DB readiness check
│       │   ├── imagekit.controller.js      # Admin client-side ImageKit auth parameters
│       │   ├── material.controller.js      # Material CRUD, search/pagination, ImageKit upload, Range PDF proxy stream
│       │   └── user.controller.js          # User profile upsert/sync, preferences sanitization, role derivation
│       ├── middlewares/
│       │   ├── auth.middleware.js          # requireAuth, optionalAuth, requireAdmin + 7-day auth_time expiry check
│       │   └── upload.middleware.js        # Multer disk storage (os.tmpdir/eduvault-uploads), 50MB limit, MIME filter
│       ├── models/
│       │   ├── Bookmark.js                 # Bookmark schema (unique userId + bookmarkKey)
│       │   ├── Feedback.js                 # Feedback schema (unique userId, rating 1-5)
│       │   ├── Material.js                 # Material schema (resourceType, unit, file metadata, views/downloads)
│       │   ├── Subject.js                  # Subject schema (code, semester, embedded 5 units)
│       │   └── User.js                     # User schema (firebaseUid, role, preferences)
│       ├── routes/
│       │   ├── index.js                    # Mounts /health, /users, /curriculum, /materials, /bookmarks, /feedback, /imagekit
│       │   ├── bookmark.routes.js
│       │   ├── curriculum.routes.js
│       │   ├── feedback.routes.js
│       │   ├── health.routes.js
│       │   ├── imagekit.routes.js
│       │   ├── material.routes.js
│       │   └── user.routes.js
│       ├── seeds/
│       │   └── seedCurriculum.js           # Seeds 32 RGPV B.Tech CSE subjects (Semesters 1-8) & sample materials
│       └── utils/
│           ├── adminAccess.js              # Parses ADMIN_EMAILS / ADMIN_EMAIL allowlist
│           └── keepAlive.js                # Production 10-min self-ping scheduler
└── frontend/
    ├── .env.example                        # Frontend VITE_API_BASE_URL & VITE_FIREBASE_* template
    ├── index.html                          # Pre-React EduVault loading splash & Google Inter font link
    ├── package.json                        # React 19, React Router 7, Firebase 13, Axios, pdfjs-dist 6, Tailwind 3, Vite 8
    ├── vite.config.js                      # Manual vendor codeSplitting (react-vendor, firebase-vendor, axios-vendor)
    ├── public/
    │   ├── favicon.svg                     # Custom shield + open book + keyhole vector favicon
    │   └── rgpv-logo.jpg
    └── src/
        ├── App.jsx                         # BrowserRouter routes, query-param state sync, loading splash, auth redirects
        ├── index.css                       # Tailwind directives, font tokens, 6 theme CSS variable/override rules
        ├── main.jsx                        # React 19 StrictMode root mount inside BrowserRouter
        ├── config/firebase.js              # Firebase app initialization & GoogleAuthProvider (prompt: select_account)
        ├── context/
        │   ├── AuthContext.jsx             # Auth state, backend role sync, 7-day auto-logout timer/listeners
        │   └── ThemeContext.jsx            # 6-theme state, html class/data-theme sync, localStorage persistence
        ├── services/api.js                 # Axios instance, Bearer token injection, 401 SESSION_EXPIRED dispatcher
        ├── components/
        │   ├── About.jsx, Feature.jsx, Home.jsx, How_it_work.jsx
        │   ├── AppHeader.jsx, AppSidebar.jsx, MobileBottomNav.jsx
        │   ├── Dashboard.jsx, Bookmark.jsx, Settings.jsx
        │   ├── GuestSignInModal.jsx, ViewerLoader.jsx, PaginatedPdfViewer.jsx
        │   └── Review.jsx                  # Placeholder stub component
        ├── pages/
        │   ├── courses.jsx, Branch.jsx, Semester.jsx, Subject.jsx, Resources.jsx, Unit.jsx
        │   ├── Feedback.jsx, Admin.jsx
        └── utils/
            ├── bookmarkStorage.js          # User-scoped localStorage cache + MongoDB bookmark sync
            ├── curriculumData.js           # Static RGPV subject & unit syllabus map (Sem 1-8)
            ├── downloadHelper.js           # Blob fetch download + ik-attachment fallback
            ├── pdfPagination.js            # Equal-part (10/20 pages) chunk math helpers
            └── sessionPolicy.js            # Fixed 7-day session expiry helpers
```

---

## 3. Key Data Flows

### 3.1 Authentication & Role Sync Flow
1. `AuthContext` listens to `onAuthStateChanged(auth)` and checks `isSessionExpired(currentUser)` via `sessionPolicy.js`.
2. If expired (`>= 7 days` since `lastSignInTime`), `performAutoLogout()` signs out of Firebase, clears local session keys, and shows `SESSION_EXPIRED_MESSAGE` on `/`.
3. If valid, `AuthContext` calls `POST /api/users/sync` with the Firebase ID token; `auth.middleware.js` verifies the signature and checks `decoded.auth_time` (`< 7 days`), and `user.controller.js` derives `isAdmin` from verified email + `ADMIN_EMAILS`.
4. `syncBookmarksForUser(uid)` merges any guest/local bookmarks into MongoDB via `POST /api/bookmarks/sync`.

### 3.2 Chunked PDF Viewing Flow
1. `Unit.jsx` (Handwritten Notes) or `Resources.jsx` (Syllabus / PYQ / Important) opens `<PaginatedPdfViewer />`.
2. `PaginatedPdfViewer` lazy-loads `pdfjs-dist/legacy/build/pdf.mjs` and its worker, then requests the PDF with `disableAutoFetch: true` and `rangeChunkSize: 65536`.
3. If the primary CDN URL fails (e.g., CORS restriction), it retries via `GET /api/materials/:id/stream`, which forwards `Range` headers and streams `206 Partial Content` from the backend; if both fail, it falls back to `<iframe />`.
4. Only the active part's `10` or `20` page slots are mounted and lazily rendered via `IntersectionObserver`.

### 3.3 Frontend Routing Map
| Path | Component | Purpose |
| :--- | :--- | :--- |
| `/` | `Home` | Landing page, hero, features, how it works, FAQ, Google Sign-In / Guest CTA |
| `/dashboard` | `Dashboard` | University selection (`RGPV`) |
| `/dashboard/courses` | `Courses` | Course selection (`B.Tech`) |
| `/dashboard/courses/branch` | `Branch` | Branch selection (`CSE` active, others coming soon) |
| `/dashboard/courses/branch/semester` | `Semester` | Semesters `1–8` |
| `/dashboard/courses/branch/semester/subject` | `Subject` | Semester subjects (passes `?sem=`) |
| `/dashboard/courses/branch/semester/subject/resources` | `Resources` | 4 resource cards + PYQ/Important list modal + PDF modal (`?sem=&subject=`) |
| `/dashboard/courses/branch/semester/subject/resources/unit` | `Unit` | Unit I–V cards + Handwritten Notes paginated PDF modal (`?sem=&subject=`) |
| `/bookmark` | `Bookmark` | Saved notes, PYQs, important guides, syllabus |
| `/settings` | `Settings` | Profile preferences & 6-theme selector |
| `/feedback` | `Feedback` | User's own review form, edit, and delete |
| `/admin` | `Admin` | Admin-only resource upload/management & feedback dashboard |

Top-level aliases (`/courses`, `/branch`, `/semester`, `/subject`, `/resources`, `/unit`) redirect to their `/dashboard/...` equivalents; unknown paths `*` fall back to `/dashboard` (signed in) or `/` (guest).

---

## 4. Database Schema Overview (MongoDB / Mongoose)

| Collection (`Model`) | Key Fields | Unique / Compound Indexes |
| :--- | :--- | :--- |
| `users` (`User`) | `firebaseUid`, `email`, `displayName`, `photoURL`, `role` (`student` \| `contributor` \| `admin`), `preferences.{university, course, branch, semester, theme}` | `firebaseUid` (unique) |
| `subjects` (`Subject`) | `code`, `name`, `university`, `course`, `branch`, `semester`, `units[{id, number, name, topics}]` | `code` (unique) |
| `materials` (`Material`) | `title`, `resourceType`, `university`, `course`, `branch`, `semester`, `subjectCode`, `unitNumber`, `unitId`, `description`, `author`, `year`, `frequency`, `file.{fileId, url, thumbnailUrl, fileName, fileType, sizeBytes, pagesCount}`, `viewsCount`, `downloadsCount`, `isPublished`, `uploadedBy` | `{ subjectCode: 1, resourceType: 1, unitNumber: 1 }` |
| `bookmarks` (`Bookmark`) | `userId`, `bookmarkKey`, `type`, `title`, `categoryLabel`, `subject`, `subjectCode`, `semester`, `branch`, `university`, `unit`, `description`, `author`, `year`, `frequency`, `pages`, `fileUrl`, `materialId` | `{ userId: 1, bookmarkKey: 1 }` (unique) |
| `feedbacks` (`Feedback`) | `userId`, `userName`, `userEmail`, `rating` (`1–5`), `comments` (`minlength: 5`) | `userId` (unique) |
