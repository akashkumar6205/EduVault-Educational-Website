# EduVault — Backend API Reference

**Base URL:** `/api` (e.g., `http://localhost:5000/api` in local dev, configured via `VITE_API_BASE_URL` in frontend).  
**Authentication Header:** `Authorization: Bearer <Firebase_ID_Token>`  
**Rate Limiting:** `300` requests per `15` minutes per IP on `/api/*` (`/health` and `/api/health` are exempt).  
**CORS Exposed Headers:** `Accept-Ranges`, `Content-Range`, `Content-Length`, `Content-Type`.

---

## 1. Health Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Root health alias returning uptime and Mongoose connection state (`200` if connected, `503` if degraded). |
| `GET` | `/api/health` | Public | API health endpoint (same handler as `/health`). |

---

## 2. User Endpoints (`/api/users`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/users/sync` | `requireAuth` | Upserts the signed-in user in MongoDB, sanitizes `preferences` (`university`, `course`, `branch`, `semester` `1–8`, `theme`), and computes `isAdmin` / `role` from verified email + `ADMIN_EMAILS`. |
| `GET` | `/api/users/profile` | `requireAuth` | Returns the authenticated user's profile and derived `isAdmin` flag (`404` if not synced yet). |
| `PUT` | `/api/users/profile` | `requireAuth` | Updates `displayName` (max `80` chars) and `preferences`. |

---

## 3. Curriculum Endpoints (`/api/curriculum`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/curriculum/universities` | Public | Returns supported universities list (`RGPV`). |
| `GET` | `/api/curriculum/courses` | Public | Returns supported courses list (`B.Tech`). |
| `GET` | `/api/curriculum/branches` | Public | Returns branches (`CSE` active; `IT`, `ECE` marked `isAvailable: false`). |
| `GET` | `/api/curriculum/subjects` | Public | Queries MongoDB `Subject` collection. Supports `semester` (`1–8`), `branch` (default `CSE`), `course`, `university`, `search`. |
| `GET` | `/api/curriculum/subjects/:code` | Public | Returns a single `Subject` by uppercase code (e.g. `BT-101`). |

---

## 4. Materials Endpoints (`/api/materials`)

### Public Material Routes
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/materials` | Public | Lists **published** (`isPublished: true`) materials with filtering & pagination (`page`, `limit` default `20` max `100`, `subjectCode`, `resourceType`, `unitNumber`, `unitId`, `semester`, `branch`, `university`, `course`, `search`). Returns `{ total, page, pages, count, data }`. |
| `GET` | `/api/materials/:id/stream` | Public | Streams the published material's PDF (`file.url`) with HTTP `Range` header pass-through (`206 Partial Content`, `Accept-Ranges: bytes`, `Content-Range`, `Cache-Control: public, max-age=3600`) for chunked `pdfjs-dist` loading. |
| `GET` | `/api/materials/:id` | Public | Returns a single material document by MongoDB `ObjectId`. |
| `POST` | `/api/materials/:id/view` | Public | Atomically increments `viewsCount` by `1`. |
| `POST` | `/api/materials/:id/download` | Public | Atomically increments `downloadsCount` by `1`. |

### Admin Material Routes
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/materials/admin/all` | `requireAuth`, `requireAdmin` | Lists both published and hidden materials (`limit` default `50` max `100`), supports `status` (`published` \| `hidden`) and returns `counts` aggregated by `resourceType` and publish status. |
| `POST` | `/api/materials/upload` | `requireAuth`, `requireAdmin` | Uploads a new material via `multipart/form-data` (`file` field, max `50 MB` to ImageKit) or direct `http(s)` `fileUrl`. Requires `title`, `resourceType` (`handwritten-notes` \| `pyq` \| `syllabus` \| `unit-wise-important`), `subjectCode`, and `semester` (`1–8`). |
| `PUT` | `/api/materials/:id` | `requireAuth`, `requireAdmin` | Updates metadata, `isPublished`, or replaces the uploaded file/URL (deletes previous ImageKit asset when replaced). |
| `PATCH` | `/api/materials/:id` | `requireAuth`, `requireAdmin` | Partial update alias to `PUT /api/materials/:id`. |
| `DELETE` | `/api/materials/:id` | `requireAuth`, `requireAdmin` | Deletes the material from MongoDB and removes its ImageKit file (if applicable). |

---

## 5. Bookmarks Endpoints (`/api/bookmarks`)
*All bookmark routes require `requireAuth` and scope strictly to `req.user.uid`.*

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/bookmarks` | `requireAuth` | Lists user bookmarks sorted by newest (`?type=all \| notes \| pyq \| important \| syllabus`). |
| `POST` | `/api/bookmarks/toggle` | `requireAuth` | Adds bookmark if absent (`201`, `bookmarked: true`) or removes it if present (`200`, `bookmarked: false`). Requires `id` (`bookmarkKey`). |
| `POST` | `/api/bookmarks/sync` | `requireAuth` | Bulk-upserts up to `200` local bookmarks on login and returns the merged server list. |
| `DELETE` | `/api/bookmarks/clear` | `requireAuth` | Deletes all bookmarks owned by the authenticated user. |

---

## 6. Feedback Endpoints (`/api/feedback`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/feedback` | `requireAuth` | Returns only the authenticated user's own feedback entries. |
| `POST` | `/api/feedback` | `requireAuth` | Creates a feedback review (`rating`: `1–5`, `comments`: min `5` chars). Enforces **1 review per user** (`409` if already submitted). |
| `PUT` | `/api/feedback/:id` | `requireAuth` | Updates a review owned by `req.user.uid`. |
| `DELETE` | `/api/feedback/:id` | `requireAuth` | Deletes a review owned by `req.user.uid`. |
| `GET` | `/api/feedback/admin/all` | `requireAuth`, `requireAdmin` | Returns paginated reviews (`page`, `limit` default `25`) and `stats: { totalReviews, avgRating }`. |

---

## 7. ImageKit Endpoints (`/api/imagekit`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/imagekit/auth` | `requireAuth`, `requireAdmin` | Returns ImageKit client upload authentication parameters (`503` if ImageKit env keys are missing). |

---

## 8. Common Error Responses

| Status | Meaning / Trigger |
| :--- | :--- |
| `400` | Invalid MongoDB `ObjectId`, missing required fields, invalid `semester`/`rating`/`resourceType`, invalid `fileUrl` protocol, unsupported upload MIME type. |
| `401` | Missing/invalid Firebase Bearer token, or **7-day session expired** (`{ success: false, code: "SESSION_EXPIRED", message: "Session expired after 7 days. Please sign in again with Google." }`). |
| `403` | Non-admin user accessing admin endpoints, unverified Firebase email, or CORS origin blocked in production. |
| `404` | Resource, subject, profile, or feedback not found (or endpoint not found). |
| `409` | User attempted to submit a second feedback review (`1` review per user). |
| `413` | Uploaded file exceeds Multer's `50 MB` limit. |
| `429` | IP exceeded `300` API requests in `15` minutes. |
| `503` | Database disconnected (`/health`), Firebase Admin not configured, or ImageKit not configured. |
