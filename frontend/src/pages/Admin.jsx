import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { getBookmarkCount } from "../utils/bookmarkStorage";
import {
  getAdminMaterials,
  uploadMaterial,
  updateMaterial,
  deleteMaterial,
  fetchAdminFeedbacks,
} from "../services/api";

const isSafeHttpUrl = (url) => typeof url === "string" && /^https?:\/\//i.test(url.trim());
import {
  rgpvUnitsMap,
  RGPV_SUBJECTS_BY_SEMESTER,
} from "../utils/curriculumData";
import AppHeader from "../components/AppHeader";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";

const RESOURCE_TYPES = [
  {
    id: "handwritten-notes",
    label: "Handwritten Notes",
    shortLabel: "Notes",
    badgeClass:
      "bg-sky-100 text-[#0284c7] dark:bg-sky-950/70 dark:text-sky-300",
  },
  {
    id: "pyq",
    label: "PYQs",
    shortLabel: "PYQ",
    badgeClass:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300",
  },
  {
    id: "syllabus",
    label: "Syllabus",
    shortLabel: "Syllabus",
    badgeClass:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  {
    id: "unit-wise-important",
    label: "Important Questions",
    shortLabel: "Important",
    badgeClass:
      "bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  },
];

const RESOURCE_TYPE_MAP = Object.fromEntries(
  RESOURCE_TYPES.map((item) => [item.id, item])
);

const INITIAL_FORM_STATE = {
  title: "",
  resourceType: "handwritten-notes",
  university: "RGPV",
  course: "B.Tech",
  branch: "CSE",
  semester: 1,
  subjectCode: "BT-101",
  unitNumber: "UNIT I",
  unitId: "u1",
  year: "",
  frequency: "",
  author: "EduVault Admin",
  description: "",
  fileUrl: "",
  isPublished: true,
};

function formatFileSize(bytes = 0) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Admin({
  onNavigateToDashboard,
  onNavigateToBookmark,
  onNavigateToSettings,
  onNavigateToFeedback,
  onNavigateToHome,
  isDarkMode: propIsDarkMode,
  onToggleTheme,
}) {
  const {
    user,
    dbUser,
    isAdmin,
    roleLoading,
    roleSyncError,
    refreshUserProfile,
    logout,
  } = useAuth();
  const attemptedAutoRetryRef = useRef(false);

  useEffect(() => {
    if (user && !dbUser && !roleLoading && !attemptedAutoRetryRef.current) {
      attemptedAutoRetryRef.current = true;
      refreshUserProfile?.();
    }
  }, [user, dbUser, roleLoading, refreshUserProfile]);
  const { isDarkMode: ctxDarkMode, toggleTheme: ctxToggleTheme } = useTheme();
  const isDarkMode = propIsDarkMode !== undefined ? propIsDarkMode : ctxDarkMode;
  const toggleTheme = onToggleTheme || ctxToggleTheme;

  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkCount());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [adminTab, setAdminTab] = useState("resources"); // "resources" | "feedback"

  const [materials, setMaterials] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [counts, setCounts] = useState({
    all: 0,
    "handwritten-notes": 0,
    pyq: 0,
    syllabus: 0,
    "unit-wise-important": 0,
    published: 0,
    hidden: 0,
  });
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");

  // Admin Feedback Viewer State
  const [feedbacks, setFeedbacks] = useState([]);
  const [feedbackPage, setFeedbackPage] = useState(1);
  const [feedbackTotalPages, setFeedbackTotalPages] = useState(1);
  const [feedbackStats, setFeedbackStats] = useState({ totalReviews: 0, avgRating: 0 });
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");

  // Filters
  const [activeType, setActiveType] = useState("all");
  const [semesterFilter, setSemesterFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal & Action states
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [formState, setFormState] = useState(INITIAL_FORM_STATE);
  const [selectedFile, setSelectedFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [previewMaterial, setPreviewMaterial] = useState(null);
  const [toast, setToast] = useState("");

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast(""), 3000);
  }, []);

  useEffect(() => {
    const updateCount = () => setBookmarkCount(getBookmarkCount());
    window.addEventListener("eduvault_bookmarks_changed", updateCount);
    return () => window.removeEventListener("eduvault_bookmarks_changed", updateCount);
  }, []);

  const fetchAdminResources = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoadingList(true);
    setListError("");
    try {
      const params = {
        page,
        limit: 25,
        status: statusFilter,
      };
      if (activeType !== "all") params.resourceType = activeType;
      if (semesterFilter !== "all") params.semester = semesterFilter;
      if (subjectFilter !== "all") params.subjectCode = subjectFilter;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const res = await getAdminMaterials(params);
      setMaterials(res?.data || []);
      setTotalPages(Math.max(1, res?.pages || 1));
      setTotalItems(res?.total || (res?.data?.length ?? 0));
      if (res?.counts) setCounts(res.counts);
    } catch (err) {
      setListError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load admin resources."
      );
    } finally {
      setLoadingList(false);
    }
  }, [user, isAdmin, page, activeType, semesterFilter, subjectFilter, statusFilter, searchQuery]);

  const fetchFeedbackList = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoadingFeedbacks(true);
    setFeedbackError("");
    try {
      const res = await fetchAdminFeedbacks({ page: feedbackPage, limit: 20 });
      setFeedbacks(Array.isArray(res?.data) ? res.data : []);
      setFeedbackTotalPages(Math.max(1, res?.pages || 1));
      if (res?.stats) setFeedbackStats(res.stats);
    } catch (err) {
      setFeedbackError(
        err?.response?.data?.message || err?.message || "Failed to load student feedback."
      );
    } finally {
      setLoadingFeedbacks(false);
    }
  }, [user, isAdmin, feedbackPage]);

  useEffect(() => {
    setPage(1);
  }, [activeType, semesterFilter, subjectFilter, statusFilter, searchQuery]);

  useEffect(() => {
    if (isAdmin && !roleLoading) {
      if (adminTab === "resources") {
        fetchAdminResources();
      } else {
        fetchFeedbackList();
      }
    }
  }, [isAdmin, roleLoading, adminTab, fetchAdminResources, fetchFeedbackList]);

  const filterSubjectOptions = useMemo(() => {
    if (semesterFilter !== "all") {
      return RGPV_SUBJECTS_BY_SEMESTER[Number(semesterFilter)] || [];
    }
    return Object.values(RGPV_SUBJECTS_BY_SEMESTER).flat();
  }, [semesterFilter]);

  const formSubjectOptions = useMemo(() => {
    return RGPV_SUBJECTS_BY_SEMESTER[Number(formState.semester)] || [];
  }, [formState.semester]);

  const formUnitOptions = useMemo(() => {
    return rgpvUnitsMap[formState.subjectCode?.toUpperCase()] || [];
  }, [formState.subjectCode]);

  const openCreateModal = () => {
    const defaultSem = semesterFilter !== "all" ? Number(semesterFilter) : 1;
    const defaultSub =
      subjectFilter !== "all"
        ? subjectFilter
        : RGPV_SUBJECTS_BY_SEMESTER[defaultSem]?.[0]?.code || "BT-101";
    const defaultUnits = rgpvUnitsMap[defaultSub] || [];
    const defaultType = activeType !== "all" ? activeType : "handwritten-notes";

    setEditingMaterial(null);
    setSelectedFile(null);
    setFormError("");
    setFormState({
      ...INITIAL_FORM_STATE,
      resourceType: defaultType,
      semester: defaultSem,
      subjectCode: defaultSub,
      unitNumber:
        defaultType === "handwritten-notes" || defaultType === "unit-wise-important"
          ? defaultUnits[0]?.number || "UNIT I"
          : "",
      unitId:
        defaultType === "handwritten-notes" || defaultType === "unit-wise-important"
          ? defaultUnits[0]?.id || "u1"
          : "",
    });
    setShowFormModal(true);
  };

  const openEditModal = (material) => {
    setEditingMaterial(material);
    setSelectedFile(null);
    setFormError("");
    setFormState({
      title: material.title || "",
      resourceType: material.resourceType || "handwritten-notes",
      university: material.university || "RGPV",
      course: material.course || "B.Tech",
      branch: material.branch || "CSE",
      semester: material.semester || 1,
      subjectCode: material.subjectCode || "BT-101",
      unitNumber: material.unitNumber || "",
      unitId: material.unitId || "",
      year: material.year || "",
      frequency: material.frequency || "",
      author: material.author || "EduVault Admin",
      description: material.description || "",
      fileUrl: material.file?.url || "",
      isPublished: material.isPublished !== false,
    });
    setShowFormModal(true);
  };

  const handleSemesterChangeInForm = (newSem) => {
    const semNum = Number(newSem);
    const subjects = RGPV_SUBJECTS_BY_SEMESTER[semNum] || [];
    const nextSubject = subjects[0]?.code || "";
    const units = rgpvUnitsMap[nextSubject] || [];
    setFormState((prev) => ({
      ...prev,
      semester: semNum,
      subjectCode: nextSubject || prev.subjectCode,
      unitNumber: units[0]?.number || "",
      unitId: units[0]?.id || "",
    }));
  };

  const handleSubjectChangeInForm = (newCode) => {
    const upper = newCode.toUpperCase();
    const units = rgpvUnitsMap[upper] || [];
    setFormState((prev) => ({
      ...prev,
      subjectCode: upper,
      unitNumber: units[0]?.number || prev.unitNumber,
      unitId: units[0]?.id || prev.unitId,
    }));
  };

  const handleUnitChangeInForm = (unitNumberValue) => {
    const matched = formUnitOptions.find((u) => u.number === unitNumberValue);
    setFormState((prev) => ({
      ...prev,
      unitNumber: unitNumberValue,
      unitId: matched?.id || "",
    }));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!formState.title.trim()) {
      setFormError("Title is required.");
      return;
    }
    if (!formState.subjectCode.trim()) {
      setFormError("Subject code is required.");
      return;
    }
    if (!editingMaterial && !selectedFile && !formState.fileUrl.trim()) {
      setFormError("Please upload a file or provide a valid document URL.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = new FormData();
      payload.append("title", formState.title.trim());
      payload.append("resourceType", formState.resourceType);
      payload.append("university", formState.university.trim() || "RGPV");
      payload.append("course", formState.course.trim() || "B.Tech");
      payload.append("branch", formState.branch.trim().toUpperCase() || "CSE");
      payload.append("semester", String(formState.semester));
      payload.append("subjectCode", formState.subjectCode.trim().toUpperCase());
      payload.append("unitNumber", formState.unitNumber || "");
      payload.append("unitId", formState.unitId || "");
      payload.append("year", formState.year.trim());
      payload.append("frequency", formState.frequency.trim());
      payload.append("author", formState.author.trim() || "EduVault Admin");
      payload.append("description", formState.description.trim());
      payload.append("isPublished", String(formState.isPublished));

      if (selectedFile) {
        payload.append("file", selectedFile);
      } else if (formState.fileUrl.trim()) {
        payload.append("fileUrl", formState.fileUrl.trim());
      }

      if (editingMaterial) {
        await updateMaterial(editingMaterial._id, payload);
        showToast("Resource updated successfully.");
      } else {
        await uploadMaterial(payload);
        showToast("Resource uploaded successfully.");
      }

      setShowFormModal(false);
      await fetchAdminResources();
    } catch (err) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to save resource."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleVisibility = async (material) => {
    setTogglingId(material._id);
    try {
      const nextPublished = !material.isPublished;
      await updateMaterial(material._id, { isPublished: nextPublished });
      showToast(
        nextPublished
          ? `"${material.title}" restored and published.`
          : `"${material.title}" removed from student view (hidden).`
      );
      await fetchAdminResources();
    } catch (err) {
      showToast(
        err?.response?.data?.message || "Failed to update visibility status."
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMaterial(deleteTarget._id);
      showToast(`"${deleteTarget.title}" permanently deleted.`);
      setDeleteTarget(null);
      await fetchAdminResources();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to delete resource.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={`min-h-screen ${
        isDarkMode ? "bg-slate-950 text-slate-100" : "bg-[#f8fafd] text-slate-800"
      } flex flex-col font-sans transition-colors duration-200 pb-16 md:pb-0`}
    >
      <AppHeader
        onNavigateToDashboard={onNavigateToDashboard}
        onNavigateToHome={onNavigateToHome}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search admin resources by title, subject, unit..."
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
        user={user}
        logout={logout}
      />

      <div className="flex-1 flex overflow-hidden">
        <AppSidebar
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          activeTab="admin"
          bookmarkCount={bookmarkCount}
          onNavigateToDashboard={onNavigateToDashboard}
          onNavigateToBookmark={onNavigateToBookmark}
          onNavigateToFeedback={onNavigateToFeedback}
          onNavigateToSettings={onNavigateToSettings}
          isDarkMode={isDarkMode}
        />

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
          {roleLoading ? (
            <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 border-4 border-[#0284c7] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-400">Verifying admin permissions...</p>
            </div>
          ) : !user || !isAdmin ? (
            <div
              className={`max-w-lg mx-auto mt-10 rounded-2xl border p-8 text-center shadow-sm ${
                isDarkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-100"
              }`}
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-500 flex items-center justify-center">
                <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
              </div>
              <h1 className="text-lg font-bold">
                {user && roleSyncError ? "Could Not Verify Admin Session" : "Admin Access Restricted"}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                {user && roleSyncError ? (
                  <>
                    Signed-in profile could not sync with the backend server (
                    <span className="font-semibold text-rose-500">{roleSyncError}</span>). Ensure the
                    backend API is running and reachable, then retry verification.
                  </>
                ) : (
                  <>
                    Only accounts whose email is configured in{" "}
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      ADMIN_EMAILS
                    </code>{" "}
                    in the backend{" "}
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">.env</code>{" "}
                    file can access and manage Notes, PYQs, Syllabus, and Important Questions.
                  </>
                )}
              </p>
              {user?.email && (
                <p className="text-[11px] text-slate-400 mt-3">
                  Signed in as: <span className="font-semibold">{user.email}</span>
                </p>
              )}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {user && (
                  <button
                    onClick={() => refreshUserProfile?.()}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Retry Verification
                  </button>
                )}
                <button
                  onClick={onNavigateToDashboard}
                  className="px-5 py-2.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Back to Dashboard
                </button>
              </div>
            </div>
          ) : (
            <div className="max-w-7xl mx-auto space-y-6">
              {/* Top Heading & Primary Action */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 mb-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Admin Resource Manager · {user.email}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                    Admin Panel — {adminTab === "resources" ? "Study Resources" : "Student Feedback"}
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {adminTab === "resources"
                      ? "Upload, edit, hide/remove, and permanently delete Handwritten Notes, PYQs, Syllabus, and Important Questions."
                      : "Review ratings and comments submitted by signed-in students."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <button
                      onClick={() => setAdminTab("resources")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        adminTab === "resources"
                          ? "bg-[#0284c7] text-white"
                          : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      }`}
                    >
                      Resources
                    </button>
                    <button
                      onClick={() => setAdminTab("feedback")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        adminTab === "feedback"
                          ? "bg-[#0284c7] text-white"
                          : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      }`}
                    >
                      Student Feedback
                    </button>
                  </div>

                  <button
                    onClick={adminTab === "resources" ? fetchAdminResources : fetchFeedbackList}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      isDarkMode
                        ? "border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    Refresh
                  </button>
                  {adminTab === "resources" && (
                    <button
                      onClick={openCreateModal}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#0284c7] hover:bg-[#0369a1] text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
                      </svg>
                      <span>Add Resource</span>
                    </button>
                  )}
                </div>
              </div>

              {adminTab === "feedback" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div
                      className={`p-4 rounded-2xl border ${
                        isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-sm"
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Total Reviews
                      </p>
                      <p className="text-xl font-black mt-1">{feedbackStats.totalReviews}</p>
                    </div>
                    <div
                      className={`p-4 rounded-2xl border ${
                        isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-sm"
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Average Rating
                      </p>
                      <p className="text-xl font-black mt-1 text-amber-500">
                        {feedbackStats.avgRating ? `${feedbackStats.avgRating} ★` : "—"}
                      </p>
                    </div>
                  </div>

                  {feedbackError && (
                    <div className="p-4 rounded-2xl border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 text-xs font-medium">
                      {feedbackError}
                    </div>
                  )}

                  <div
                    className={`rounded-2xl border overflow-hidden ${
                      isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-sm"
                    }`}
                  >
                    {loadingFeedbacks ? (
                      <div className="p-12 flex flex-col items-center justify-center gap-3">
                        <div className="w-8 h-8 border-4 border-[#0284c7] border-t-transparent rounded-full animate-spin" />
                        <p className="text-xs text-slate-400">Loading student feedback...</p>
                      </div>
                    ) : feedbacks.length === 0 ? (
                      <div className="p-12 text-center">
                        <p className="text-sm font-bold">No student reviews yet</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Submitted ratings and comments will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {feedbacks.map((fb) => (
                          <div key={fb._id} className="p-4 sm:p-5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold">{fb.userName || "Student"}</span>
                                {fb.userEmail && (
                                  <span className="text-[11px] text-slate-400">({fb.userEmail})</span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-500">
                                  {"★".repeat(fb.rating || 0)}{"☆".repeat(Math.max(0, 5 - (fb.rating || 0)))}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {fb.createdAt ? new Date(fb.createdAt).toLocaleDateString() : ""}
                                </span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {fb.comments}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {feedbackTotalPages > 1 && (
                    <div className="flex items-center justify-between text-xs pt-2">
                      <span className="text-slate-400">
                        Page {feedbackPage} of {feedbackTotalPages}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={feedbackPage <= 1}
                          onClick={() => setFeedbackPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          Previous
                        </button>
                        <button
                          disabled={feedbackPage >= feedbackTotalPages}
                          onClick={() => setFeedbackPage((p) => Math.min(feedbackTotalPages, p + 1))}
                          className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>

              {/* Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { id: "all", label: "All Resources", count: counts.all },
                  { id: "handwritten-notes", label: "Notes", count: counts["handwritten-notes"] },
                  { id: "pyq", label: "PYQs", count: counts.pyq },
                  { id: "syllabus", label: "Syllabus", count: counts.syllabus },
                  { id: "unit-wise-important", label: "Important Qs", count: counts["unit-wise-important"] },
                  { id: "hidden-card", label: "Hidden", count: counts.hidden, statusTarget: "hidden" },
                ].map((stat) => {
                  const isActive = stat.statusTarget
                    ? statusFilter === "hidden"
                    : activeType === stat.id && statusFilter !== "hidden";
                  return (
                    <button
                      key={stat.id}
                      onClick={() => {
                        if (stat.statusTarget) {
                          setActiveType("all");
                          setStatusFilter("hidden");
                        } else {
                          setActiveType(stat.id);
                          setStatusFilter("all");
                        }
                      }}
                      className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                        isActive
                          ? "border-[#0284c7] ring-2 ring-[#0284c7]/20 bg-sky-50/50 dark:bg-sky-950/30"
                          : isDarkMode
                          ? "bg-slate-900 border-slate-800 hover:border-slate-700"
                          : "bg-white border-slate-100 hover:border-slate-200 shadow-sm"
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {stat.label}
                      </p>
                      <p className="text-xl font-black mt-1">{stat.count}</p>
                    </button>
                  );
                })}
              </div>

              {/* Filter Toolbar */}
              <div
                className={`p-4 rounded-2xl border flex flex-wrap items-center gap-3 ${
                  isDarkMode
                    ? "bg-slate-900 border-slate-800"
                    : "bg-white border-slate-100 shadow-sm"
                }`}
              >
                {/* Category Tabs */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setActiveType("all")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      activeType === "all"
                        ? "bg-[#0284c7] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    All
                  </button>
                  {RESOURCE_TYPES.map((type) => (
                    <button
                      key={type.id}
                      onClick={() => setActiveType(type.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        activeType === type.id
                          ? "bg-[#0284c7] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {type.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 ml-auto w-full lg:w-auto">
                  {/* Mobile search */}
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title or code..."
                    className={`sm:hidden flex-1 min-w-[160px] px-3 py-1.5 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />

                  <select
                    value={semesterFilter}
                    onChange={(e) => {
                      setSemesterFilter(e.target.value);
                      setSubjectFilter("all");
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs border cursor-pointer ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    <option value="all">All Semesters</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                      <option key={sem} value={sem}>
                        Semester {sem}
                      </option>
                    ))}
                  </select>

                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className={`px-3 py-1.5 rounded-xl text-xs border max-w-[200px] cursor-pointer ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    <option value="all">All Subjects</option>
                    {filterSubjectOptions.map((sub) => (
                      <option key={sub.code} value={sub.code}>
                        {sub.code} · {sub.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={`px-3 py-1.5 rounded-xl text-xs border cursor-pointer ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    <option value="all">All Status</option>
                    <option value="published">Published Only</option>
                    <option value="hidden">Hidden / Removed</option>
                  </select>
                </div>
              </div>

              {/* Error Banner */}
              {listError && (
                <div className="p-4 rounded-2xl border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 text-xs font-medium">
                  {listError}
                </div>
              )}

              {/* Resources Table / List */}
              <div
                className={`rounded-2xl border overflow-hidden ${
                  isDarkMode
                    ? "bg-slate-900 border-slate-800"
                    : "bg-white border-slate-100 shadow-sm"
                }`}
              >
                {loadingList ? (
                  <div className="p-12 flex flex-col items-center justify-center gap-3">
                    <div className="w-8 h-8 border-4 border-[#0284c7] border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs text-slate-400">Loading resources...</p>
                  </div>
                ) : materials.length === 0 ? (
                  <div className="p-12 text-center">
                    <p className="text-sm font-bold">No resources found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Try clearing filters or click &quot;Add Resource&quot; to upload Notes, PYQs, Syllabus, or Important Questions.
                    </p>
                    <button
                      onClick={openCreateModal}
                      className="mt-4 px-4 py-2 rounded-xl bg-[#0284c7] text-white text-xs font-semibold hover:bg-[#0369a1] cursor-pointer"
                    >
                      + Add Resource
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {materials.map((item) => {
                      const typeInfo = RESOURCE_TYPE_MAP[item.resourceType] || {
                        shortLabel: item.resourceType,
                        badgeClass: "bg-slate-100 text-slate-600",
                      };
                      const isPublished = item.isPublished !== false;

                      return (
                        <div
                          key={item._id}
                          className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${typeInfo.badgeClass}`}
                              >
                                {typeInfo.shortLabel}
                              </span>
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                {item.subjectCode}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                Sem {item.semester} · {item.branch}
                              </span>
                              {item.unitNumber && (
                                <span className="text-[11px] font-medium text-[#0284c7]">
                                  · {item.unitNumber}
                                </span>
                              )}
                              {item.year && (
                                <span className="text-[11px] text-indigo-500 font-medium">
                                  · Year: {item.year}
                                </span>
                              )}
                              {item.frequency && (
                                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                  · {item.frequency}
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isPublished
                                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                    : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                                }`}
                              >
                                {isPublished ? "Published" : "Hidden"}
                              </span>
                            </div>

                            <h3 className="text-sm font-bold truncate">{item.title}</h3>

                            {item.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                                {item.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                              <span>File: {item.file?.fileName || "document.pdf"}</span>
                              {item.file?.sizeBytes > 0 && (
                                <span>· {formatFileSize(item.file.sizeBytes)}</span>
                              )}
                              <span>· By {item.author || "Admin"}</span>
                            </div>
                          </div>

                          {/* Row Action Buttons */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isSafeHttpUrl(item.file?.url) && (
                              <button
                                onClick={() => setPreviewMaterial(item)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                  isDarkMode
                                    ? "border-slate-700 hover:bg-slate-800 text-slate-200"
                                    : "border-slate-200 hover:bg-slate-100 text-slate-700"
                                }`}
                              >
                                View
                              </button>
                            )}

                            <button
                              onClick={() => openEditModal(item)}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-50 text-[#0284c7] hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-950 transition-colors cursor-pointer"
                            >
                              Edit
                            </button>

                            <button
                              disabled={togglingId === item._id}
                              onClick={() => handleToggleVisibility(item)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                isPublished
                                  ? "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                              }`}
                            >
                              {togglingId === item._id
                                ? "Updating..."
                                : isPublished
                                ? "Remove / Hide"
                                : "Restore"}
                            </button>

                            <button
                              onClick={() => setDeleteTarget(item)}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/70 transition-colors cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-400">
                    Page {page} of {totalPages} ({totalItems} resources)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
              </>
              )}
            </div>
          )}
        </main>
      </div>

      <MobileBottomNav
        activeTab="admin"
        bookmarkCount={bookmarkCount}
        onNavigateToDashboard={onNavigateToDashboard}
        onNavigateToBookmark={onNavigateToBookmark}
        onNavigateToFeedback={onNavigateToFeedback}
        onNavigateToSettings={onNavigateToSettings}
        isDarkMode={isDarkMode}
      />

      {/* ─── Add / Edit Resource Modal ─── */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm">
          <div
            className={`w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
              isDarkMode
                ? "bg-slate-900 border-slate-800 text-slate-100"
                : "bg-white border-slate-100 text-slate-800"
            }`}
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingMaterial ? "Edit Resource" : "Add New Study Resource"}
              </h2>
              <button
                onClick={() => setShowFormModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 overflow-y-auto space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300 text-xs">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Resource Type *
                  </label>
                  <select
                    value={formState.resourceType}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        resourceType: e.target.value,
                      }))
                    }
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  >
                    {RESOURCE_TYPES.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Title *
                  </label>
                  <input
                    type="text"
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. BT-101 Unit 1 Handwritten Notes"
                    required
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    University
                  </label>
                  <input
                    type="text"
                    value={formState.university}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, university: e.target.value }))
                    }
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Course
                  </label>
                  <input
                    type="text"
                    value={formState.course}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, course: e.target.value }))
                    }
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Branch
                  </label>
                  <input
                    type="text"
                    value={formState.branch}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, branch: e.target.value }))
                    }
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Semester *
                  </label>
                  <select
                    value={formState.semester}
                    onChange={(e) => handleSemesterChangeInForm(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                      <option key={sem} value={sem}>
                        Semester {sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Subject *
                  </label>
                  <select
                    value={
                      formSubjectOptions.some((s) => s.code === formState.subjectCode)
                        ? formState.subjectCode
                        : "__custom__"
                    }
                    onChange={(e) => {
                      if (e.target.value !== "__custom__") {
                        handleSubjectChangeInForm(e.target.value);
                      }
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  >
                    {formSubjectOptions.map((sub) => (
                      <option key={sub.code} value={sub.code}>
                        {sub.code} · {sub.name}
                      </option>
                    ))}
                    <option value="__custom__">Custom Subject Code</option>
                  </select>
                  <input
                    type="text"
                    value={formState.subjectCode}
                    onChange={(e) => handleSubjectChangeInForm(e.target.value)}
                    placeholder="Subject Code (e.g. BT-101)"
                    className={`mt-2 w-full px-3 py-2 rounded-xl text-xs border uppercase ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Unit (for Notes / Important Qs)
                  </label>
                  <select
                    value={formState.unitNumber}
                    onChange={(e) => handleUnitChangeInForm(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  >
                    <option value="">All Units / Not Applicable</option>
                    {formUnitOptions.map((u) => (
                      <option key={u.id} value={u.number}>
                        {u.number} · {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Year (for PYQs)
                  </label>
                  <input
                    type="text"
                    value={formState.year}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, year: e.target.value }))
                    }
                    placeholder="e.g. Dec 2024"
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Frequency (Important Qs)
                  </label>
                  <input
                    type="text"
                    value={formState.frequency}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, frequency: e.target.value }))
                    }
                    placeholder="e.g. Repeated 4 times"
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Author / Contributor
                  </label>
                  <input
                    type="text"
                    value={formState.author}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, author: e.target.value }))
                    }
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-800 border-slate-700 text-slate-100"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Optional summary of topics covered..."
                  className={`w-full px-3 py-2 rounded-xl text-xs border ${
                    isDarkMode
                      ? "bg-slate-800 border-slate-700 text-slate-100"
                      : "bg-slate-50 border-slate-200 text-slate-800"
                  }`}
                />
              </div>

              {/* File Upload or Direct URL */}
              <div
                className={`p-4 rounded-xl border space-y-3 ${
                  isDarkMode
                    ? "bg-slate-800/50 border-slate-700"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {editingMaterial
                      ? "Replace File (optional, PDF/Images/Doc up to 50MB)"
                      : "Upload File (PDF/Images/Doc up to 50MB)"}
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0284c7] file:text-white hover:file:bg-[#0369a1] cursor-pointer"
                  />
                  {selectedFile && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                      Selected: {selectedFile.name} ({formatFileSize(selectedFile.size)})
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Or Direct File URL
                  </label>
                  <input
                    type="url"
                    value={formState.fileUrl}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, fileUrl: e.target.value }))
                    }
                    placeholder="https://ik.imagekit.io/..."
                    className={`w-full px-3 py-2 rounded-xl text-xs border ${
                      isDarkMode
                        ? "bg-slate-900 border-slate-700 text-slate-100"
                        : "bg-white border-slate-200 text-slate-800"
                    }`}
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.isPublished}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      isPublished: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-[#0284c7] focus:ring-[#0284c7]"
                />
                <span>Published (visible to students)</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                    isDarkMode
                      ? "border-slate-700 hover:bg-slate-800"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0284c7] hover:bg-[#0369a1] text-white disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? "Saving..."
                    : editingMaterial
                    ? "Save Changes"
                    : "Upload Resource"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Delete Confirmation Modal ─── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${
              isDarkMode
                ? "bg-slate-900 border-slate-800 text-slate-100"
                : "bg-white border-slate-100 text-slate-800"
            }`}
          >
            <h3 className="text-base font-bold text-red-500">
              Permanently Delete Resource?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              This will permanently delete{" "}
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {deleteTarget.title}
              </span>{" "}
              from MongoDB and ImageKit storage. If you only want to hide it from students temporarily, use &quot;Remove / Hide&quot; instead.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  isDarkMode
                    ? "border-slate-700 hover:bg-slate-800"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Document Preview Modal ─── */}
      {previewMaterial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm">
          <div
            className={`w-full max-w-5xl h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
              isDarkMode
                ? "bg-slate-900 border-slate-800 text-slate-100"
                : "bg-white border-slate-100 text-slate-800"
            }`}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">{previewMaterial.title}</h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {previewMaterial.subjectCode} · {previewMaterial.resourceType}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isSafeHttpUrl(previewMaterial.file?.url) && (
                  <a
                    href={previewMaterial.file?.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0284c7] text-white hover:bg-[#0369a1]"
                  >
                    Open in New Tab
                  </a>
                )}
                <button
                  onClick={() => setPreviewMaterial(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
            {isSafeHttpUrl(previewMaterial.file?.url) ? (
              <iframe
                src={previewMaterial.file?.url}
                title={previewMaterial.title}
                className="w-full flex-1 border-0 bg-slate-100 dark:bg-slate-950"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-rose-500 p-6">
                Invalid or unsafe preview URL.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── Toast ─── */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2 bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold">
          <span className="text-emerald-400 dark:text-emerald-600">✓</span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
