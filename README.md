# EduVault — University Study Vault & Exam Preparation Platform

**EduVault** is a full-stack academic study platform built with **React 19 (Vite + Tailwind CSS)**, **Node.js / Express**, **MongoDB (Mongoose)**, **Firebase Authentication / Admin SDK**, and **ImageKit CDN**. It organizes university engineering materials—starting with **RGPV B.Tech CSE (Semesters 1–8, 32 subjects, 5 units each)**—into Handwritten Notes, Previous Year Question Papers (PYQs), Official Syllabi, and Unit-Wise Important Topics.

---

## Key Features

- **Structured Curriculum Navigation:** Drill down from `University (RGPV)` → `Course (B.Tech)` → `Branch (CSE)` → `Semester (1–8)` → `Subject` → `Resources` → `Unit (I–V)` with search filtering at every level.
- **Chunked & Paginated PDF Viewer (`10` / `20` Pages per Part):** `PaginatedPdfViewer` uses `pdfjs-dist` (`legacy` build + HTTP `Range` requests with `disableAutoFetch: true`) and a backend range-streaming fallback (`GET /api/materials/:id/stream`) so large 100+ page notes load in equal parts of `10` or `20` pages instead of downloading all at once.
- **Google Authentication & 7-Day Auto-Logout:** Firebase Google Sign-In (`signInWithPopup` with automatic `signInWithRedirect` fallback), Guest Mode preview with `GuestSignInModal`, and a fixed **7-day session expiry** enforced on both client (`sessionPolicy.js` / `AuthContext.jsx`) and server (`auth.middleware.js`).
- **Cloud-Synced Bookmarks:** User-scoped `localStorage` cache synchronized with MongoDB (`/api/bookmarks`), supporting category filters, previews, and direct downloads.
- **6 Curated Interface Themes:** `light`, `dark`, `cosmic-gold`, `emerald-sage`, `ocean-cyan`, and `crimson-velvet`, persisted locally and synced to `User.preferences`.
- **Feedback & Ratings:** Authenticated students can submit, edit, and delete their review (1–5 stars, 1 review per user).
- **Admin Content Panel (`/admin`):** Allowlist-protected (`ADMIN_EMAILS`) dashboard for uploading PDFs/documents up to `50 MB` to ImageKit (or attaching HTTP URLs), editing metadata, toggling publish/hide visibility, deleting materials, and reviewing user feedback stats.
- **Production Hardening:** `helmet`, origin-allowlisted CORS with exposed Range headers, `express-rate-limit` (`300` req / `15` min on `/api`), disk-backed Multer temp uploads, graceful server shutdown, and a 10-minute `/health` keep-alive pinger.

---

## Project Structure

```text
notes/
├── docs/                                   # Detailed project documentation
│   ├── prd.md                              # Product requirements & user roles
│   ├── architecture.md                     # System architecture, routing & schemas
│   ├── apis.md                             # REST API endpoint reference
│   ├── design.md                           # Design system, themes & UI components
│   ├── rules.md                            # Security, auth & engineering rules
│   ├── phase.md                            # Development phases & roadmap
│   └── memery.md                           # Technical decisions & known gotchas
├── backend/
│   ├── .env.example                        # Backend environment variable template
│   ├── package.json
│   └── src/
│       ├── app.js                          # Express app, Helmet, CORS, rate limit, error handler
│       ├── server.js                       # DB-first startup, graceful shutdown, keep-alive
│       ├── config/                         # db.js, firebaseAdmin.js, imagekit.js
│       ├── controllers/                    # user, curriculum, material, bookmark, feedback, imagekit, health
│       ├── middlewares/                    # auth.middleware.js, upload.middleware.js
│       ├── models/                         # User, Subject, Material, Bookmark, Feedback
│       ├── routes/                         # Aggregated /api router & resource route files
│       ├── seeds/seedCurriculum.js         # Seeds 32 RGPV B.Tech CSE subjects & sample materials
│       └── utils/                          # adminAccess.js, keepAlive.js
├── frontend/
│   ├── .env.example                        # Frontend environment variable template
│   ├── index.html                          # Pre-React EduVault splash & fonts
│   ├── package.json
│   ├── vite.config.js                      # Vite config with vendor codeSplitting
│   ├── public/                             # Custom shield+book favicon.svg, rgpv-logo.jpg
│   └── src/
│       ├── App.jsx                         # React Router routes, query sync, loading splash
│       ├── index.css                       # Tailwind directives & 6 theme palettes
│       ├── config/firebase.js              # Firebase Web SDK & GoogleAuthProvider
│       ├── context/                        # AuthContext.jsx, ThemeContext.jsx
│       ├── services/api.js                 # Axios client, ID token & 401 expiry interceptors
│       ├── components/                     # Home, Dashboard, Bookmark, Settings, PaginatedPdfViewer, ViewerLoader, etc.
│       ├── pages/                          # courses, Branch, Semester, Subject, Resources, Unit, Feedback, Admin
│       └── utils/                          # bookmarkStorage, curriculumData, downloadHelper, pdfPagination, sessionPolicy
└── package.json                            # Root workspace scripts
```

---

## Getting Started

### 1. Prerequisites
- **Node.js** (v18+; v22+/v24 recommended)
- **MongoDB** (local instance or MongoDB Atlas)
- **Firebase Project** (with Google Sign-In enabled)
- **ImageKit Account** (for file uploads in Admin Panel)

### 2. Environment Setup

#### Backend (`backend/.env` — see `backend/.env.example`)
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/notes_db
CLIENT_URL=http://localhost:5173
ALLOWED_ORIGINS=http://localhost:5173,https://your-frontend.vercel.app
ALLOW_DEV_AUTH=false

FIREBASE_PROJECT_ID=your_firebase_project_id
ADMIN_EMAILS=your-admin-email@gmail.com

IMAGEKIT_PUBLIC_KEY=your_imagekit_public_key
IMAGEKIT_PRIVATE_KEY=your_imagekit_private_key
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/your_imagekit_id

KEEP_ALIVE_ENABLED=false
```

#### Frontend (`frontend/.env` — see `frontend/.env.example`)
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

### 3. Install Dependencies & Seed Curriculum
```bash
npm --prefix backend install
npm --prefix frontend install
npm --prefix backend run seed
```

### 4. Run Locally

From the project root (`notes/`):
- **Start Backend (`http://localhost:5000`):**
  ```bash
  npm run dev:backend
  ```
- **Start Frontend (`http://localhost:5173`):**
  ```bash
  npm run dev:frontend
  ```
- **Build Frontend for Production:**
  ```bash
  npm run build:frontend
  ```

---

## API & Documentation

- **Health Check:** `GET /health` and `GET /api/health` (exempt from API rate limiting)
- **Full Documentation (`docs/`):**
  - [Product Requirements (PRD)](./docs/prd.md)
  - [System Architecture](./docs/architecture.md)
  - [API Reference](./docs/apis.md)
  - [Design System](./docs/design.md)
  - [Security & Engineering Rules](./docs/rules.md)
  - [Development Phases](./docs/phase.md)
  - [Project Memory & Gotchas](./docs/memery.md)
