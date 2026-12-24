// Utility for managing bookmarks across Notes, PYQs, and Important Questions
import {
  fetchUserBookmarks,
  toggleServerBookmark,
  syncServerBookmarks,
  clearServerBookmarks,
} from "../services/api";

const BASE_STORAGE_KEY = "eduvault_bookmarks";
let activeUserId = null;
let cachedStorageKey = null;
let cachedBookmarks = null;
let cachedBookmarkIds = null;

function setBookmarkCache(storageKey, list) {
  cachedStorageKey = storageKey;
  cachedBookmarks = list;
  cachedBookmarkIds = new Set(list.map((item) => item.id));
}

function invalidateBookmarkCache() {
  cachedStorageKey = null;
  cachedBookmarks = null;
  cachedBookmarkIds = null;
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key.startsWith(BASE_STORAGE_KEY)) {
      invalidateBookmarkCache();
      window.dispatchEvent(new Event("eduvault_bookmarks_changed"));
    }
  });
}

// Known dummy sample bookmark IDs to prune if they exist in user's localStorage
const SAMPLE_IDS = new Set([
  "note-chem-bt101",
  "note-math1-bt102",
  "pyq-chem-2023",
  "pyq-electrical-2023",
  "imp-chem-u1",
  "imp-math-u5",
  "imp-bee-u1",
]);

export const SAMPLE_BOOKMARKS = [];

function getStorageKey(uid = activeUserId) {
  return uid ? `${BASE_STORAGE_KEY}_${uid}` : `${BASE_STORAGE_KEY}_guest`;
}

function normalizeBookmark(item) {
  if (!item || typeof item !== "object") return null;
  const resolvedId = String(item.id || item.bookmarkKey || "").trim();
  if (!resolvedId || SAMPLE_IDS.has(resolvedId)) return null;
  return {
    ...item,
    id: resolvedId,
    bookmarkKey: item.bookmarkKey || resolvedId,
  };
}

function readRawList(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeBookmark).filter(Boolean);
  } catch {
    return [];
  }
}

export function setActiveBookmarkUser(uid) {
  const nextUid = uid || null;
  if (activeUserId === nextUid) return;
  activeUserId = nextUid;
  invalidateBookmarkCache();
  if (!nextUid) {
    try {
      localStorage.removeItem(BASE_STORAGE_KEY);
      localStorage.removeItem(`${BASE_STORAGE_KEY}_guest`);
    } catch (_) {}
  }
  window.dispatchEvent(new Event("eduvault_bookmarks_changed"));
}

/**
 * Sync local guest/cached bookmarks with MongoDB when a user signs in
 */
export async function syncBookmarksForUser(uid) {
  if (!uid) return [];
  activeUserId = uid;

  const userKey = getStorageKey(uid);
  const guestKey = getStorageKey(null);
  const userCached = readRawList(userKey);
  const guestBookmarks = readRawList(guestKey);
  const legacyBookmarks = readRawList(BASE_STORAGE_KEY);

  // Combine any local unsynced bookmarks deduplicated by id
  const mergedMap = new Map();
  [...guestBookmarks, ...legacyBookmarks, ...userCached].forEach((item) => {
    if (item && item.id && !mergedMap.has(item.id)) {
      mergedMap.set(item.id, item);
    }
  });
  const localToSync = Array.from(mergedMap.values());

  // Clear one-time guest/legacy containers once absorbed
  try {
    localStorage.removeItem(guestKey);
    localStorage.removeItem(BASE_STORAGE_KEY);
  } catch (_) {}

  try {
    const response =
      localToSync.length > 0
        ? await syncServerBookmarks(localToSync)
        : await fetchUserBookmarks("all");

    const serverList = Array.isArray(response?.data)
      ? response.data.map(normalizeBookmark).filter(Boolean)
      : localToSync;

    saveBookmarks(serverList, uid);
    return serverList;
  } catch (err) {
    console.warn("[Bookmarks] Could not sync bookmarks with server:", err?.message || err);
    saveBookmarks(localToSync, uid);
    return localToSync;
  }
}

/**
 * Get all bookmarks from user-scoped localStorage (no sample data)
 * Always guarantees returning an Array to prevent "list.some is not a function" errors.
 */
export function getBookmarks() {
  const storageKey = getStorageKey();
  if (cachedStorageKey === storageKey && Array.isArray(cachedBookmarks)) {
    return cachedBookmarks;
  }
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      localStorage.setItem(storageKey, JSON.stringify([]));
      setBookmarkCache(storageKey, []);
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.map(normalizeBookmark).filter(Boolean);
      if (cleaned.length !== parsed.length) {
        localStorage.setItem(storageKey, JSON.stringify(cleaned));
      }
      setBookmarkCache(storageKey, cleaned);
      return cleaned;
    }
    localStorage.setItem(storageKey, JSON.stringify([]));
    setBookmarkCache(storageKey, []);
    return [];
  } catch (err) {
    console.error("Error reading bookmarks from localStorage:", err);
    try {
      localStorage.setItem(storageKey, JSON.stringify([]));
    } catch (_) {}
    setBookmarkCache(storageKey, []);
    return [];
  }
}

/**
 * Save bookmarks array to user-scoped localStorage and notify listeners
 */
export function saveBookmarks(list, uid = activeUserId) {
  const storageKey = getStorageKey(uid);
  try {
    const safeList = Array.isArray(list) ? list.map(normalizeBookmark).filter(Boolean) : [];
    localStorage.setItem(storageKey, JSON.stringify(safeList));
    if (uid === activeUserId) {
      setBookmarkCache(storageKey, safeList);
    } else {
      invalidateBookmarkCache();
    }
    window.dispatchEvent(new Event("eduvault_bookmarks_changed"));
  } catch (err) {
    console.error("Error saving bookmarks to localStorage:", err);
  }
}

/**
 * Clear all bookmarks for the active scope
 */
export function clearAllBookmarks() {
  saveBookmarks([]);
  if (activeUserId) {
    clearServerBookmarks().catch((err) => {
      console.warn("[Bookmarks] Could not clear bookmarks on server:", err?.message || err);
    });
  }
  return [];
}

/**
 * Check if a specific item is bookmarked by ID (O(1) via cached Set)
 */
export function isBookmarked(id) {
  if (!id) return false;
  const storageKey = getStorageKey();
  if (cachedStorageKey !== storageKey || !cachedBookmarkIds) {
    getBookmarks();
  }
  return cachedBookmarkIds ? cachedBookmarkIds.has(String(id)) : false;
}

/**
 * Add a new bookmark item
 */
export function addBookmark(item) {
  const normalized = normalizeBookmark(item);
  if (!normalized) return getBookmarks();
  const list = getBookmarks();
  const safeList = Array.isArray(list) ? list : [];
  if (safeList.some((b) => b && b.id === normalized.id)) return safeList;
  const updated = [normalized, ...safeList];
  saveBookmarks(updated);
  return updated;
}

/**
 * Remove a bookmark by ID
 */
export function removeBookmark(id) {
  if (!id) return getBookmarks();
  const list = getBookmarks();
  const safeList = Array.isArray(list) ? list : [];
  const updated = safeList.filter((b) => b && b.id !== id);
  saveBookmarks(updated);
  if (activeUserId) {
    const removed = safeList.find((b) => b && b.id === id);
    if (removed) {
      toggleServerBookmark(removed).catch((err) => {
        console.warn("[Bookmarks] Could not remove bookmark on server:", err?.message || err);
      });
    }
  }
  return updated;
}

/**
 * Toggle bookmark status
 */
export function toggleBookmark(item) {
  const normalized = normalizeBookmark(item);
  if (!normalized) return { bookmarked: false, list: getBookmarks() };

  const currentlyBookmarked = isBookmarked(normalized.id);

  if (activeUserId) {
    toggleServerBookmark(normalized).catch((err) => {
      console.warn("[Bookmarks] Could not sync bookmark toggle to server:", err?.message || err);
    });
  }

  if (currentlyBookmarked) {
    const safeList = getBookmarks().filter((b) => b && b.id !== normalized.id);
    saveBookmarks(safeList);
    return { bookmarked: false, list: safeList };
  }
  return { bookmarked: true, list: addBookmark(normalized) };
}

/**
 * Get count of bookmarks
 */
export function getBookmarkCount() {
  const list = getBookmarks();
  return Array.isArray(list) ? list.length : 0;
}

/**
 * Reset bookmarks (clears all)
 */
export function resetSampleBookmarks() {
  return clearAllBookmarks();
}
