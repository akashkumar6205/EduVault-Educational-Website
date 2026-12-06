import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { getBookmarkCount } from "../utils/bookmarkStorage";
import {
  submitServerFeedback,
  fetchFeedbacks,
  updateServerFeedback,
  deleteServerFeedback,
} from "../services/api";
import AppHeader from "../components/AppHeader";
import AppSidebar from "../components/AppSidebar";

const FEEDBACK_STORAGE_KEY = "eduvault_feedbacks";

const RATING_LABELS = {
  0: "Select rating",
  1: "1 - Poor",
  2: "2 - Fair",
  3: "3 - Good",
  4: "4 - Very Good",
  5: "5 - Excellent!",
};

const normalizeReview = (item, index = 0) => {
  const id = item._id || item.id || `local-${item.createdAt || Date.now()}-${index}`;
  return {
    ...item,
    id: String(id),
    _id: item._id ? String(item._id) : undefined,
    rating: Number(item.rating) || 0,
  };
};

const readLocalUserReviews = (uid) => {
  if (!uid) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(FEEDBACK_STORAGE_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r) => r && r.userId === uid)
      .map((r, idx) => normalizeReview(r, idx))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  } catch {
    return [];
  }
};

const writeLocalUserReviews = (uid, userReviews) => {
  if (!uid) return;
  try {
    const raw = JSON.parse(localStorage.getItem(FEEDBACK_STORAGE_KEY) || "[]");
    const otherUsers = Array.isArray(raw) ? raw.filter((r) => r && r.userId !== uid) : [];
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify([...userReviews, ...otherUsers]));
  } catch (err) {
    console.warn("Could not persist feedback locally:", err);
  }
};

const formatReviewDate = (dateStr) => {
  if (!dateStr) return "Just now";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

function StarPicker({
  value,
  hoverValue,
  onChange,
  onHover,
  disabled = false,
  isDarkMode = false,
  sizeClass = "w-7 h-7 sm:w-8 sm:h-8",
}) {
  return (
    <div className={`flex items-center gap-1.5 sm:gap-2 ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const isFilled = (hoverValue || value) >= star;
        return (
          <button
            key={star}
            type="button"
            disabled={disabled}
            onClick={() => onChange?.(star)}
            onMouseEnter={() => !disabled && onHover?.(star)}
            onMouseLeave={() => !disabled && onHover?.(0)}
            className={`p-0.5 focus:outline-none transition-transform ${
              disabled ? "cursor-not-allowed" : "hover:scale-110 cursor-pointer"
            }`}
            title={disabled ? "Please sign in to rate" : `${star} Star`}
          >
            <svg
              className={`${sizeClass} transition-colors ${
                isFilled
                  ? "text-amber-400 fill-amber-400"
                  : isDarkMode
                    ? "text-slate-600 fill-transparent hover:text-amber-300"
                    : "text-slate-300 fill-transparent hover:text-amber-300"
              }`}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

export default function Feedback({
  onNavigateToDashboard,
  onNavigateToSettings,
  onNavigateToBookmark,
  onNavigateToHome,
  isDarkMode: propIsDarkMode,
  onToggleTheme,
}) {
  const { user, logout, signInWithGoogle, signingIn, error: authError } = useAuth();
  const { isDarkMode: ctxDarkMode, toggleTheme: ctxToggleTheme } = useTheme();
  const isDarkMode = propIsDarkMode !== undefined ? propIsDarkMode : ctxDarkMode;
  const toggleTheme = onToggleTheme || ctxToggleTheme;
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkCount());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleBookmarkChange = () => setBookmarkCount(getBookmarkCount());
    window.addEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
    return () => window.removeEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
  }, []);

  // User's own reviews only (never global app ratings)
  const [myReviews, setMyReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  // New review form state
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusBanner, setStatusBanner] = useState("");

  // Edit review state
  const [editingId, setEditingId] = useState(null);
  const [editRating, setEditRating] = useState(0);
  const [editHoverRating, setEditHoverRating] = useState(0);
  const [editComments, setEditComments] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation state
  const [deletingId, setDeletingId] = useState(null);
  const [deletingInProgress, setDeletingInProgress] = useState(false);

  const showStatus = useCallback((msg) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(""), 3500);
  }, []);

  // Load ONLY the signed-in user's own reviews
  useEffect(() => {
    if (!user?.uid) {
      setMyReviews([]);
      setEditingId(null);
      setDeletingId(null);
      return;
    }

    const localReviews = readLocalUserReviews(user.uid);
    setMyReviews(localReviews);

    let active = true;
    setLoadingReviews(true);
    fetchFeedbacks()
      .then((res) => {
        if (!active || !Array.isArray(res?.data)) return;
        const serverReviews = res.data
          .filter((item) => item.userId === user.uid)
          .map((item, idx) => normalizeReview(item, idx))
          .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

        setMyReviews(serverReviews);
        writeLocalUserReviews(user.uid, serverReviews);
      })
      .catch(() => {
        // Offline / backend unavailable: keep user-scoped cached reviews
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });

    return () => {
      active = false;
    };
  }, [user?.uid]);

  const displayName = user?.displayName || (user ? "EduVault Student" : "Guest User");
  const displayEmail = user?.email || (user ? "" : "Not logged in");
  const userInitial = user?.displayName
    ? user.displayName.charAt(0).toUpperCase()
    : user?.email
      ? user.email.charAt(0).toUpperCase()
      : "G";

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
      setErrorMsg("");
    } catch (err) {
      console.error("Sign-in error on feedback page:", err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!user) {
      setErrorMsg("You must be logged in to submit feedback. Only logged-in users are able to give feedback.");
      return;
    }

    if (rating === 0) {
      setErrorMsg("Please select a rating of at least 1 star.");
      return;
    }
    if (comments.trim().length < 5) {
      setErrorMsg("Please write comments with at least 5 characters.");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");

    const payload = {
      rating,
      comments: comments.trim(),
    };

    try {
      const serverRes = await submitServerFeedback(payload);
      if (!serverRes?.data) {
        throw new Error("Unexpected response from server while submitting feedback.");
      }
      const createdReview = normalizeReview(serverRes.data);

      setMyReviews((prev) => {
        const next = [createdReview, ...prev.filter((r) => r.id !== createdReview.id)];
        writeLocalUserReviews(user.uid, next);
        return next;
      });

      setRating(0);
      setHoverRating(0);
      setComments("");
      showStatus("Thank you! Your review has been submitted.");
    } catch (serverErr) {
      const message =
        serverErr?.response?.data?.message ||
        serverErr?.message ||
        "Could not submit feedback. Please try again.";
      setErrorMsg(message);

      // If backend says user already submitted (409), refresh their review from server
      if (serverErr?.response?.status === 409) {
        fetchFeedbacks()
          .then((res) => {
            if (!Array.isArray(res?.data)) return;
            const serverReviews = res.data
              .filter((item) => item.userId === user.uid)
              .map((item, idx) => normalizeReview(item, idx));
            setMyReviews(serverReviews);
            writeLocalUserReviews(user.uid, serverReviews);
          })
          .catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (review) => {
    setDeletingId(null);
    setEditingId(review.id);
    setEditRating(review.rating);
    setEditHoverRating(0);
    setEditComments(review.comments);
    setEditError("");
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditRating(0);
    setEditHoverRating(0);
    setEditComments("");
    setEditError("");
  };

  const handleSaveEdit = async (review) => {
    if (!user) return;
    if (editRating === 0) {
      setEditError("Please select a rating of at least 1 star.");
      return;
    }
    if (editComments.trim().length < 5) {
      setEditError("Please write comments with at least 5 characters.");
      return;
    }

    setSavingEdit(true);
    setEditError("");

    try {
      if (!review._id) {
        throw new Error("This review is not linked to a server record and cannot be edited.");
      }

      const serverRes = await updateServerFeedback(review._id, {
        rating: editRating,
        comments: editComments.trim(),
      });
      if (!serverRes?.data) {
        throw new Error("Unexpected response from server while updating feedback.");
      }

      const updatedRecord = normalizeReview(serverRes.data);

      setMyReviews((prev) => {
        const next = prev.map((item) => (item.id === review.id ? updatedRecord : item));
        writeLocalUserReviews(user.uid, next);
        return next;
      });

      cancelEditing();
      showStatus("Your feedback has been updated.");
    } catch (serverErr) {
      const message =
        serverErr?.response?.data?.message ||
        serverErr?.message ||
        "Could not update feedback on server. Please try again.";
      setEditError(message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteReview = async (review) => {
    if (!user) return;
    setDeletingInProgress(true);
    setErrorMsg("");

    try {
      if (!review._id) {
        throw new Error("This review is not linked to a server record.");
      }
      await deleteServerFeedback(review._id);

      setMyReviews((prev) => {
        const next = prev.filter((item) => item.id !== review.id);
        writeLocalUserReviews(user.uid, next);
        return next;
      });

      if (editingId === review.id) {
        cancelEditing();
      }
      setDeletingId(null);
      showStatus("Feedback deleted.");
    } catch (serverErr) {
      const message =
        serverErr?.response?.data?.message ||
        serverErr?.message ||
        "Could not delete feedback from server. Please try again.";
      setErrorMsg(message);
      setDeletingId(null);
    } finally {
      setDeletingInProgress(false);
    }
  };

  return (
    <div className={`min-h-screen ${isDarkMode ? "bg-slate-950 text-slate-100" : "bg-[#f8fafd] text-slate-800"} flex flex-col font-sans transition-colors duration-200`}>
      {/* ─── Top Responsive Navbar ─── */}
      <AppHeader
        onNavigateToDashboard={onNavigateToDashboard}
        onNavigateToHome={onNavigateToHome}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
        user={user}
        logout={logout}
        badgeText="Feedback"
      />

      {/* ─── Body Layout: Left Sidebar + Main Content ─── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar (Desktop + Mobile Drawer) */}
        <AppSidebar
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          activeTab="feedback"
          bookmarkCount={bookmarkCount}
          onNavigateToDashboard={onNavigateToDashboard}
          onNavigateToBookmark={onNavigateToBookmark}
          onNavigateToFeedback={() => { }}
          onNavigateToSettings={onNavigateToSettings}
          backShortcuts={[
            {
              label: "Back to Dashboard",
              onClick: onNavigateToDashboard,
              primary: true,
            },
          ]}
          isDarkMode={isDarkMode}
        />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-16 py-6 sm:py-10">
          <div className="max-w-2xl mx-auto">
            {/* Header: Speech Bubble Icon + Title + Subtitle */}
            <div className="mb-6">
              <div className="flex items-center gap-3">
                <svg
                  className="w-8 h-8 text-[#0284c7] shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <h1 className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                  Rate & Share Feedback
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2">
                Your feedback shapes our study materials and software updates! Tell us what you think of EduVault.
              </p>
            </div>

            {/* ─── Login Status Notice Banner (When Not Logged In) ─── */}
            {!user && (
              <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-in">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400">
                      Login Required to Submit Feedback
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      You are currently not signed in. Only logged-in users are able to give feedback. Please sign in to submit your rating and comments.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0284c7] hover:bg-[#0369a1] shadow-sm transition-all shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
                  </svg>
                  <span>{signingIn ? "Signing In..." : "Sign in with Google"}</span>
                </button>
              </div>
            )}

            {/* Auth Context Global Error Message if any */}
            {authError && (
              <div className="mb-6 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{authError}</span>
              </div>
            )}

            {/* Success Status Banner */}
            {statusBanner && (
              <div className="mb-6 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-between gap-2 animate-fade-in">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{statusBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusBanner("")}
                  className="text-emerald-500 hover:text-emerald-700 font-bold px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* ─── User's Own Submitted Review (Private to Current User) ─── */}
            {user && (myReviews.length > 0 || loadingReviews) && (
              <section className="mb-8">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5">
                    <h2 className={`text-base sm:text-lg font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                      Your Review & Rating
                    </h2>
                  </div>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                    Visible only to you
                  </span>
                </div>

                {loadingReviews && myReviews.length === 0 ? (
                  <div className={`rounded-2xl p-6 border text-center text-xs text-slate-400 ${
                    isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200/80"
                  }`}>
                    Loading your reviews...
                  </div>
                ) : (
                  <div className="space-y-4">
                    {myReviews.map((review) => {
                      const isEditing = editingId === review.id;
                      const isConfirmingDelete = deletingId === review.id;
                      const isEdited =
                        review.updatedAt &&
                        review.createdAt &&
                        new Date(review.updatedAt).getTime() - new Date(review.createdAt).getTime() > 2000;

                      return (
                        <div
                          key={review.id}
                          className={`rounded-2xl p-5 sm:p-6 border shadow-sm transition-colors ${
                            isDarkMode
                              ? "bg-slate-900 border-slate-800"
                              : "bg-white border-slate-200/80"
                          }`}
                        >
                          {isEditing ? (
                            <div className="space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`text-xs font-bold ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                                  Edit Your Review
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#e0f2fe] text-[#0284c7]">
                                  {RATING_LABELS[editHoverRating || editRating]}
                                </span>
                              </div>

                              <StarPicker
                                value={editRating}
                                hoverValue={editHoverRating}
                                onChange={(star) => {
                                  setEditRating(star);
                                  setEditError("");
                                }}
                                onHover={setEditHoverRating}
                                isDarkMode={isDarkMode}
                                sizeClass="w-6 h-6 sm:w-7 sm:h-7"
                              />

                              <textarea
                                rows={3}
                                value={editComments}
                                onChange={(e) => {
                                  setEditComments(e.target.value);
                                  if (e.target.value.trim().length >= 5) {
                                    setEditError("");
                                  }
                                }}
                                className={`w-full p-3.5 rounded-xl text-xs sm:text-sm border transition-all focus:outline-none focus:ring-2 resize-none ${
                                  isDarkMode
                                    ? "bg-slate-800/80 border-slate-700 text-slate-100 placeholder-slate-400 focus:bg-slate-800 focus:ring-[#0284c7]/30"
                                    : "bg-white border-slate-200 text-slate-800 placeholder-slate-400 focus:border-[#0284c7]/60 focus:ring-[#0284c7]/30"
                                }`}
                                placeholder="Update your review comments..."
                              />

                              {editError && (
                                <p className="text-xs text-red-500">{editError}</p>
                              )}

                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={cancelEditing}
                                  disabled={savingEdit}
                                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                    isDarkMode
                                      ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                                  }`}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(review)}
                                  disabled={savingEdit}
                                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0284c7] hover:bg-[#0369a1] text-white transition-all cursor-pointer disabled:opacity-60"
                                >
                                  {savingEdit ? "Saving..." : "Save Changes"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {/* Top Row: Stars + Rating Label + Edit/Delete */}
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <svg
                                        key={star}
                                        className={`w-4 h-4 sm:w-5 sm:h-5 ${
                                          review.rating >= star
                                            ? "text-amber-400 fill-amber-400"
                                            : isDarkMode
                                              ? "text-slate-700 fill-transparent"
                                              : "text-slate-200 fill-transparent"
                                        }`}
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        strokeWidth="1.6"
                                      >
                                        <path
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                          d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                                        />
                                      </svg>
                                    ))}
                                  </div>
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#e0f2fe] text-[#0284c7]">
                                    {RATING_LABELS[review.rating] || `${review.rating} Stars`}
                                  </span>
                                </div>

                                {/* Edit & Delete Actions */}
                                {!isConfirmingDelete && (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => startEditing(review)}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                        isDarkMode
                                          ? "border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-sky-400"
                                          : "border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0284c7]"
                                      }`}
                                      title="Edit feedback"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                      </svg>
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingId(review.id)}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                        isDarkMode
                                          ? "border-slate-700 text-rose-400 hover:bg-rose-950/40 hover:border-rose-800"
                                          : "border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                                      }`}
                                      title="Delete feedback"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                      </svg>
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Comment Body */}
                              <p className={`mt-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                                isDarkMode ? "text-slate-200" : "text-slate-700"
                              }`}>
                                {review.comments}
                              </p>

                              {/* Footer: Date + Delete Confirmation */}
                              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                                <div className="flex items-center gap-2">
                                  <span>{formatReviewDate(review.createdAt)}</span>
                                  {isEdited && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium">
                                      Edited
                                    </span>
                                  )}
                                </div>

                                {isConfirmingDelete && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-rose-500 font-semibold">Delete this review?</span>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteReview(review)}
                                      disabled={deletingInProgress}
                                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-60"
                                    >
                                      {deletingInProgress ? "Deleting..." : "Confirm"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingId(null)}
                                      disabled={deletingInProgress}
                                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                        isDarkMode
                                          ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                                          : "border-slate-200 text-slate-600 hover:bg-slate-50"
                                      }`}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ─── Feedback Form Card (Shown Only When User Has Not Reviewed Yet) ─── */}
            {(!user || (!loadingReviews && myReviews.length === 0)) && (
              <form
                onSubmit={handleSubmit}
                className={`rounded-2xl p-6 sm:p-8 border shadow-sm transition-colors ${isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200/80"
                  }`}
              >

              {/* 1. Rate Your Experience */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className={`text-sm font-bold ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                    1. Rate Your Experience
                  </h2>
                  {!user && (
                    <span className="text-[11px] font-medium text-amber-500 dark:text-amber-400 flex items-center gap-1">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      Login required
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 flex-wrap">
                  <StarPicker
                    value={rating}
                    hoverValue={hoverRating}
                    onChange={(star) => {
                      if (!user) {
                        setErrorMsg("Please sign in first. Only logged-in users can give feedback.");
                        return;
                      }
                      setRating(star);
                      setErrorMsg("");
                    }}
                    onHover={(star) => user && setHoverRating(star)}
                    disabled={!user}
                    isDarkMode={isDarkMode}
                  />

                  {/* Dynamic Rating Pill Badge */}
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold ${!user
                    ? "bg-slate-100 dark:bg-slate-800 text-slate-400"
                    : rating > 0
                      ? "bg-[#e0f2fe] text-[#0284c7]"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}>
                    {!user ? "Login to rate" : RATING_LABELS[hoverRating || rating]}
                  </span>
                </div>
              </div>

              {/* 2. Write Your Comments */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className={`text-sm font-bold ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                    2. Write Your Comments
                  </h2>
                  {!user && (
                    <span className="text-[11px] font-medium text-amber-500 dark:text-amber-400 flex items-center gap-1">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      Disabled for guests
                    </span>
                  )}
                </div>

                <div className="relative">
                  <textarea
                    rows={5}
                    value={comments}
                    disabled={!user}
                    onChange={(e) => {
                      setComments(e.target.value);
                      if (e.target.value.trim().length >= 5) {
                        setErrorMsg("");
                      }
                    }}
                    placeholder={
                      user
                        ? "What do you like about EduVault? What features or study files would you like us to add? Feel free to write anything..."
                        : "You must be signed in to write and submit feedback. Please sign in using the button above."
                    }
                    className={`w-full p-4 rounded-xl text-xs sm:text-sm border transition-all focus:outline-none focus:ring-2 resize-none ${!user
                      ? "bg-slate-100/70 border-slate-200 text-slate-400 dark:bg-slate-800/40 dark:border-slate-800 dark:text-slate-500 cursor-not-allowed"
                      : isDarkMode
                        ? "bg-slate-800/80 border-slate-700 text-slate-100 placeholder-slate-400 focus:bg-slate-800 focus:ring-[#0284c7]/30"
                        : "bg-white border-slate-200 text-slate-800 placeholder-slate-400 focus:border-[#0284c7]/60 focus:ring-[#0284c7]/30"
                      }`}
                  />
                </div>

                <p className="text-[11px] text-slate-400 mt-2 text-right">
                  {user
                    ? "At least 5 characters. Only you can view, edit, or delete your submitted ratings."
                    : "Feedback is restricted to authenticated users only."}
                </p>
              </div>

              {/* Error Banner */}
              {errorMsg && (
                <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{errorMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setErrorMsg("")}
                    className="text-red-400 hover:text-red-600 font-bold px-1"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Profile row + Submit Button */}
              <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
                {/* Left: User Identity */}
                <div className="flex items-center gap-3">
                  {user ? (
                    <>
                      <div className="w-10 h-10 rounded-full bg-[#7c3aed] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-sm overflow-hidden">
                        {user.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt={displayName}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span>{userInitial}</span>
                        )}
                      </div>
                      <div>
                        <p className={`text-xs font-bold leading-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                          {displayName}
                        </p>
                        <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
                          {displayEmail}
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500 flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                      </div>
                      <div>
                        <p className={`text-xs font-bold leading-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                          Guest User
                        </p>
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-tight mt-0.5">
                          Not logged in · Login required to give feedback
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {/* Right: Submit Review Button or Sign In Button */}
                {user ? (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-[#0284c7] hover:bg-[#0369a1] shadow-md shadow-[#0284c7]/25 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13"></line>
                      <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                    </svg>
                    <span>
                      {submitting ? "Submitting..." : "Submit Review"}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={signingIn}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-[#0284c7] hover:bg-[#0369a1] shadow-md shadow-[#0284c7]/25 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-60"
                    title="Sign in with Google to give feedback"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
                    </svg>
                    <span>{signingIn ? "Signing In..." : "Sign in to Give Feedback"}</span>
                  </button>
                )}
              </div>
            </form>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
