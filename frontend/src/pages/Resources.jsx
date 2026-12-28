import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import {
  getBookmarkCount,
  isBookmarked,
  toggleBookmark,
} from "../utils/bookmarkStorage";
import {
  getMaterials,
  recordMaterialView,
  recordMaterialDownload,
} from "../services/api";
import { downloadPdfFile } from "../utils/downloadHelper";
import { rgpvUnitsMap } from "../utils/curriculumData";
import AppHeader from "../components/AppHeader";
import AppSidebar from "../components/AppSidebar";
import GuestSignInModal from "../components/GuestSignInModal";
import ViewerLoader, { useLoadingProgress } from "../components/ViewerLoader";

const PaginatedPdfViewer = lazy(() => import("../components/PaginatedPdfViewer"));

const isSafeHttpUrl = (url) => typeof url === "string" && /^https?:\/\//i.test(url.trim());

export default function Resources({
  university = { code: "RGPV", name: "Rajiv Gandhi Proudyogiki Vishwavidyalaya" },
  course = { id: "btech", code: "B.Tech", name: "Bachelor of Technology", duration: "4 Years · 8 Semesters" },
  branch = { id: "cse", code: "CSE", name: "Computer Science & Engineering" },
  semester = { id: 1, name: "Semester 1" },
  subject = { id: "chem", code: "BT-101", name: "Engineering Chemistry" },
  onNavigateToDashboard,
  onNavigateToCourses,
  onNavigateToBranch,
  onNavigateToSemester,
  onNavigateToSubject,
  onNavigateToSettings,
  onNavigateToFeedback,
  onNavigateToBookmark,
  onNavigateToHome,
  onNavigateToUnit,
  onSelectResource,
  isDarkMode: propIsDarkMode,
  onToggleTheme,
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { isDarkMode: ctxDarkMode, toggleTheme: ctxToggleTheme } = useTheme();
  const isDarkMode = propIsDarkMode !== undefined ? propIsDarkMode : ctxDarkMode;
  const toggleTheme = onToggleTheme || ctxToggleTheme;
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedResource, setSelectedResource] = useState(null);
  const [showPdfViewer, setShowPdfViewer] = useState(false);
  const [viewerMaterial, setViewerMaterial] = useState(null);
  const [activeListCategory, setActiveListCategory] = useState(null);
  const [listPage, setListPage] = useState(1);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [viewerSession, setViewerSession] = useState(0);
  const [pendingSyllabusViewer, setPendingSyllabusViewer] = useState(false);
  const [subjectMaterials, setSubjectMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [materialsProgress, setMaterialsProgress] = useState(0);
  const [materialsError, setMaterialsError] = useState("");
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkCount());
  const [toastMessage, setToastMessage] = useState("");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [pendingResource, setPendingResource] = useState(null);
  const [pendingMaterialId, setPendingMaterialId] = useState(null);
  const prevSubjectCodeRef = useRef(subject?.code);
  const loadedSubjectCodeRef = useRef("");

  const syllabusBookmarkId = `syllabus-${subject?.code || "BT101"}`;
  const [syllabusIsBookmarked, setSyllabusIsBookmarked] = useState(() =>
    isBookmarked(syllabusBookmarkId)
  );

  useEffect(() => {
    const handleBookmarkChange = () => {
      setBookmarkCount(getBookmarkCount());
      setSyllabusIsBookmarked(isBookmarked(syllabusBookmarkId));
    };
    window.addEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
    return () => window.removeEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
  }, [syllabusBookmarkId]);

  const loadSubjectMaterials = () => {
    if (!subject?.code) return;
    const requestedCode = subject.code;
    setLoadingMaterials(true);
    setMaterialsProgress(0);
    setMaterialsError("");
    getMaterials(
      {
        subjectCode: requestedCode,
        branch: branch?.code,
        limit: 100,
      },
      (progressEvent) => {
        if (progressEvent?.total) {
          const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setMaterialsProgress(pct);
        }
      }
    )
      .then((res) => {
        loadedSubjectCodeRef.current = requestedCode;
        setSubjectMaterials(Array.isArray(res?.data) ? res.data : []);
      })
      .catch((err) => {
        loadedSubjectCodeRef.current = requestedCode;
        setSubjectMaterials([]);
        setMaterialsError(err?.response?.data?.message || err?.message || "Failed to load materials.");
      })
      .finally(() => setLoadingMaterials(false));
  };

  useEffect(() => {
    loadSubjectMaterials();
  }, [subject?.code, branch?.code]);

  const notesMaterials = subjectMaterials.filter((m) => m.resourceType === "handwritten-notes");
  const pyqMaterials = subjectMaterials.filter((m) => m.resourceType === "pyq");
  const syllabusMaterial = subjectMaterials.find((m) => m.resourceType === "syllabus") || null;
  const importantMaterials = subjectMaterials.filter((m) => m.resourceType === "unit-wise-important");

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 3000);
  };

  const syllabusUrl = isSafeHttpUrl(syllabusMaterial?.file?.url) ? syllabusMaterial.file.url : "";
  const activeViewerUrl = isSafeHttpUrl(viewerMaterial?.file?.url) ? viewerMaterial.file.url : "";

  const openMaterialInViewer = (mat) => {
    if (!mat || !isSafeHttpUrl(mat?.file?.url)) {
      showToast("This document does not have a valid PDF file attached yet.");
      return;
    }
    if (mat._id) {
      recordMaterialView(mat._id).catch(() => {});
    }
    setPendingSyllabusViewer(false);
    setViewerMaterial(mat);
    setIframeLoaded(false);
    setViewerSession((prev) => prev + 1);
    setShowPdfViewer(true);
  };

  const handleDownloadMaterial = async (mat, fallbackName, e) => {
    if (e) e.stopPropagation();
    const url = mat?.file?.url;
    if (!isSafeHttpUrl(url)) {
      showToast("No uploaded PDF is available to download yet.");
      return;
    }
    if (mat?._id) {
      recordMaterialDownload(mat._id).catch(() => {});
    }
    const fileName = mat?.file?.fileName || fallbackName || `${subject?.code || "Document"}.pdf`;
    showToast(`Downloading ${fileName}...`);
    await downloadPdfFile(url, fileName);
  };

  const handleOpenSyllabusPdf = () => {
    if (loadingMaterials || loadedSubjectCodeRef.current !== subject?.code) {
      setPendingSyllabusViewer(true);
      setViewerMaterial(null);
      setIframeLoaded(false);
      setViewerSession((prev) => prev + 1);
      setShowPdfViewer(true);
      return;
    }
    if (!syllabusUrl) {
      showToast(`Syllabus PDF hasn't been uploaded yet for ${subject?.code || "this subject"}.`);
      return;
    }
    openMaterialInViewer(syllabusMaterial);
  };

  useEffect(() => {
    if (!pendingSyllabusViewer || loadingMaterials || loadedSubjectCodeRef.current !== subject?.code) return;
    setPendingSyllabusViewer(false);
    if (syllabusUrl && syllabusMaterial) {
      if (syllabusMaterial._id) {
        recordMaterialView(syllabusMaterial._id).catch(() => {});
      }
      setViewerMaterial(syllabusMaterial);
      setIframeLoaded(false);
    }
  }, [pendingSyllabusViewer, loadingMaterials, syllabusUrl, syllabusMaterial]);

  const listLoader = useLoadingProgress({
    active: Boolean(activeListCategory),
    isLoaded: !loadingMaterials,
    externalProgress: materialsProgress,
    sessionKey: activeListCategory || "none",
  });

  const isViewerContentLoaded = !pendingSyllabusViewer && (!activeViewerUrl || iframeLoaded);
  const viewerLoader = useLoadingProgress({
    active: showPdfViewer && (pendingSyllabusViewer || Boolean(activeViewerUrl)),
    isLoaded: isViewerContentLoaded,
    externalProgress: pendingSyllabusViewer ? materialsProgress : 0,
    sessionKey: viewerSession,
  });

  const handleDownloadSyllabusPdf = async (e) => {
    if (e) e.stopPropagation();
    if (!syllabusUrl) {
      showToast(`Syllabus PDF hasn't been uploaded yet for ${subject?.code || "this subject"}.`);
      return;
    }
    await handleDownloadMaterial(
      syllabusMaterial,
      `${(subject?.code || "Subject").replace("-", "")}_Official_Syllabus.pdf`
    );
  };

  const handleToggleSyllabusBookmark = (e) => {
    if (e) e.stopPropagation();
    if (!user) {
      setPendingResource(resourcesList.find((r) => r.id === "syllabus") || null);
      setShowGuestModal(true);
      return;
    }
    if (!syllabusUrl) {
      showToast("Cannot bookmark syllabus before its PDF is uploaded.");
      return;
    }
    const itemToSave = {
      id: syllabusBookmarkId,
      type: "syllabus",
      categoryLabel: "Official Syllabus",
      title: `${subject.code ? `${subject.code} ` : ""}Syllabus: ${subject.name}`,
      subject: subject.name,
      subjectCode: subject.code,
      semester: semester.name,
      branch: branch.code,
      university: university.code,
      description: `Official RGPV curriculum outline for ${subject.name} (${subject.code})`,
      fileUrl: syllabusUrl,
      materialId: syllabusMaterial?._id || null,
      date: "Saved",
    };

    const res = toggleBookmark(itemToSave);
    setSyllabusIsBookmarked(res.bookmarked);
    showToast(
      res.bookmarked
        ? `Saved "${subject.code} Syllabus" to Bookmarks!`
        : `Removed "${subject.code} Syllabus" from Bookmarks`
    );
  };

  const handleToggleMaterialBookmark = (mat, type, categoryLabel, e) => {
    if (e) e.stopPropagation();
    if (!user) {
      setShowGuestModal(true);
      return;
    }
    const bmId = `mat-${mat._id}`;
    const itemToSave = {
      id: bmId,
      type,
      categoryLabel,
      title: mat.title || `${subject.code} ${categoryLabel}`,
      subject: subject.name,
      subjectCode: mat.subjectCode || subject.code,
      semester: semester.name,
      branch: mat.branch || branch.code,
      university: mat.university || university.code,
      unit: mat.unitNumber || "",
      year: mat.year || "",
      frequency: mat.frequency || "",
      author: mat.author || "EduVault",
      description: mat.description || `${categoryLabel} for ${subject.name}`,
      fileUrl: isSafeHttpUrl(mat?.file?.url) ? mat.file.url : "",
      materialId: mat._id,
      date: "Saved",
    };
    const res = toggleBookmark(itemToSave);
    setBookmarkCount(getBookmarkCount());
    showToast(res.bookmarked ? `Saved "${itemToSave.title}" to Bookmarks!` : `Removed from Bookmarks`);
  };

    // Four resources requested
    const resourcesList = [
      {
        id: "handwritten-notes",
        name: "Handwritten Notes",
        subtitle: notesMaterials.length > 0 ? `${notesMaterials.length} file${notesMaterials.length > 1 ? "s" : ""} uploaded` : "Verified chapter-wise notes",
        actionText: "Browse Units →",
        icon: (
          <svg className="w-6 h-6 text-[#0284c7]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
        ),
      },
      {
        id: "pyq",
        name: "PYQ",
        subtitle: pyqMaterials.length > 0 ? `${pyqMaterials.length} paper${pyqMaterials.length > 1 ? "s" : ""} available` : "Previous year question papers",
        actionText: "View PYQs →",
        icon: (
          <svg className="w-6 h-6 text-[#0284c7]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        ),
      },
      {
        id: "syllabus",
        name: "Syllabus",
        subtitle: loadingMaterials ? "Checking availability..." : syllabusUrl ? "Official PDF available" : "Not uploaded yet",
        actionText: syllabusUrl ? "View PDF →" : "Check Status →",
        icon: (
          <svg className="w-6 h-6 text-[#0284c7]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        ),
      },
      {
        id: "unit-wise-important",
        name: "Unit Wise Important",
        subtitle: importantMaterials.length > 0 ? `${importantMaterials.length} guide${importantMaterials.length > 1 ? "s" : ""} available` : "High-yield repeated exam topics",
        actionText: "View Topics →",
        icon: (
          <svg className="w-6 h-6 text-[#0284c7]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
          </svg>
        ),
      },
    ];

    const filteredResources = resourcesList.filter((res) =>
      res.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      res.subtitle.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const openResource = (res) => {
      if (!res) return;
      setSelectedResource(res);
      if (res.id === "handwritten-notes" && onNavigateToUnit) {
        onNavigateToUnit(res, subject);
      } else if (res.id === "syllabus") {
        handleOpenSyllabusPdf();
      } else if (res.id === "pyq" || res.id === "unit-wise-important") {
        setListPage(1);
        setActiveListCategory(res.id);
        if (onSelectResource) onSelectResource(res);
      } else if (onSelectResource) {
        onSelectResource(res);
      }
    };

    const handleResourceClick = (res) => {
      if (!user) {
        setPendingResource(res);
        try {
          sessionStorage.setItem(
            "eduvault_pending_guest_action",
            JSON.stringify({ page: "resources", subjectCode: subject?.code, resourceId: res.id })
          );
        } catch (_) {}
        setShowGuestModal(true);
        return;
      }
      openResource(res);
    };

    useEffect(() => {
      if (!user || loadingMaterials) return;
      try {
        const raw = sessionStorage.getItem("eduvault_pending_guest_action");
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed?.page === "resources" && parsed?.subjectCode === subject?.code && parsed?.resourceId) {
          sessionStorage.removeItem("eduvault_pending_guest_action");
          const match = resourcesList.find((r) => r.id === parsed.resourceId);
          if (match) openResource(match);
        }
      } catch (_) {}
    }, [user, loadingMaterials, subject?.code]);

    // Handle direct deep-link query params (?resource=pyq|syllabus|unit-wise-important|handwritten-notes&materialId=...)
    useEffect(() => {
      const params = new URLSearchParams(location.search);
      const resourceParam = params.get("resource");
      const materialIdParam = params.get("materialId");

      if (prevSubjectCodeRef.current !== subject?.code) {
        prevSubjectCodeRef.current = subject?.code;
        if (!resourceParam) {
          setActiveListCategory(null);
          setShowPdfViewer(false);
          setViewerMaterial(null);
        }
      }

      if (!resourceParam) return;

      const match = resourcesList.find((r) => r.id === resourceParam);
      params.delete("resource");
      params.delete("materialId");
      const nextSearch = params.toString();
      navigate(
        nextSearch ? `${location.pathname}?${nextSearch}` : location.pathname,
        { replace: true }
      );

      if (materialIdParam) {
        setPendingMaterialId(materialIdParam);
      }
      if (match) {
        handleResourceClick(match);
      }
    }, [location.search, location.pathname, subject?.code]);

    // If a specific materialId was requested via global search, open it once materials load
    useEffect(() => {
      if (!pendingMaterialId || loadingMaterials || loadedSubjectCodeRef.current !== subject?.code || !user) return;
      const targetMat = subjectMaterials.find((m) => m._id === pendingMaterialId);
      setPendingMaterialId(null);
      if (targetMat) {
        openMaterialInViewer(targetMat);
      }
    }, [pendingMaterialId, loadingMaterials, subjectMaterials, user, subject?.code]);

    return (
      <div className={`min-h-screen ${isDarkMode ? "bg-slate-950 text-slate-100" : "bg-[#f8fafd] text-slate-800"} flex flex-col font-sans transition-colors duration-200`}>
        {/* ─── Top Responsive Navbar ─── */}
        <AppHeader
          onNavigateToDashboard={onNavigateToDashboard}
          onNavigateToHome={onNavigateToHome}
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search resources (notes, pyq, syllabus)..."
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          user={user}
          logout={logout}
          badgeText={`${university?.code} · ${subject?.code || subject?.name}`}
        />

        {/* ─── Main Shell: Left Sidebar + Content Area ─── */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Sidebar (Desktop + Mobile Drawer) */}
          <AppSidebar
            isMobileOpen={isMobileMenuOpen}
            onCloseMobile={() => setIsMobileMenuOpen(false)}
            activeTab="dashboard"
            bookmarkCount={bookmarkCount}
            onNavigateToDashboard={onNavigateToDashboard}
            onNavigateToBookmark={onNavigateToBookmark}
            onNavigateToFeedback={onNavigateToFeedback}
            onNavigateToSettings={onNavigateToSettings}
            backShortcuts={[
              {
                label: "Back to Subjects",
                onClick: onNavigateToSubject,
                primary: true,
              },
              {
                label: "Change Semester",
                onClick: onNavigateToSemester,
                primary: false,
              },
              {
                label: "Change Branch",
                onClick: onNavigateToBranch,
                primary: false,
              },
              {
                label: "Change University",
                onClick: onNavigateToDashboard,
                primary: false,
              },
            ]}
            isDarkMode={isDarkMode}
          />

          {/* Main Content Area */}
          <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8">
            {/* Breadcrumb Steps */}
            <div className="flex items-center gap-2 text-xs overflow-x-auto no-scrollbar py-1 whitespace-nowrap mb-6">
              <button
                onClick={onNavigateToDashboard}
                className="text-slate-600 dark:text-slate-300 font-semibold hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
              >
                {university.code || "University"}
              </button>
              <span className="text-slate-300 shrink-0">›</span>
              <button
                onClick={onNavigateToCourses}
                className="text-slate-600 dark:text-slate-300 font-semibold hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
              >
                {course.code || "Course"}
              </button>
              <span className="text-slate-300 shrink-0">›</span>
              <button
                onClick={onNavigateToBranch}
                className="text-slate-600 dark:text-slate-300 font-semibold hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
              >
                {branch.code || "Branch"}
              </button>
              <span className="text-slate-300 shrink-0">›</span>
              <button
                onClick={onNavigateToSemester}
                className="text-slate-600 dark:text-slate-300 font-semibold hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
              >
                {semester.name || "Semester"}
              </button>
              <span className="text-slate-300 shrink-0">›</span>
              <button
                onClick={onNavigateToSubject}
                className="text-slate-600 dark:text-slate-300 font-semibold hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
              >
                {subject.code || subject.name || "Subject"}
              </button>
              <span className="text-slate-300 shrink-0">›</span>
              <span className="bg-[#e0f2fe] text-[#0284c7] font-bold px-3 py-1 rounded-full shadow-sm shrink-0">
                Resources
              </span>
            </div>

            {/* Selected Path Banner Pill */}
            {/* <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 dark:border-sky-900/50 bg-[#e0f2fe]/60 px-3.5 sm:px-4 py-1.5 mb-6 text-xs text-[#0284c7] font-semibold max-w-full truncate">
              <span className="w-2 h-2 rounded-full bg-[#0284c7] animate-pulse shrink-0" />
              <span className="truncate">
                {university.code} • {course.code} • {branch.code} • {semester.name} • {subject.code ? `${subject.code} - ` : ""}{subject.name}
              </span>
            </div> */}

            {/* Section Heading */}
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                  Select Resource
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Access verified handwritten notes, previous year papers, official syllabus, and unit-wise important topics.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={onNavigateToSubject}
                  className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm hover:border-[#0284c7] hover:bg-[#e0f2fe]/30 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  <svg className="w-4 h-4 text-[#0284c7] transition-transform duration-200 group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  <span>Back to Subjects</span>
                </button>
              </div>
            </div>

            {/* Empty search state */}
            {filteredResources.length === 0 && (
              <div className={`p-12 text-center rounded-2xl border ${isDarkMode ? "bg-slate-900/50 border-slate-800" : "bg-white border-slate-100"}`}>
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No resources match "{searchQuery}"</h3>
                <p className="text-xs text-slate-400 mt-1">Try searching with a different resource name.</p>
                <button
                  onClick={() => setSearchQuery("")}
                  className="mt-4 px-4 py-2 bg-[#0284c7] text-white text-xs font-semibold rounded-xl hover:bg-[#0369a1] transition-all cursor-pointer"
                >
                  Clear Search
                </button>
              </div>
            )}

            {/* ─── 4 Resources Cards Grid (Medium Card Size) ─── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 max-w-5xl">
              {filteredResources.map((res) => {
                const isSyllabusCard = res.id === "syllabus";

                return (
                  <div
                    key={res.id}
                    onClick={() => handleResourceClick(res)}
                    className={`group relative rounded-2xl p-6 border transition-all duration-200 flex flex-col items-center justify-between text-center cursor-pointer min-h-[175px] sm:min-h-[190px] ${isDarkMode
                      ? "bg-slate-900 border-slate-800 hover:border-[#0284c7]/50 hover:bg-slate-800/80"
                      : "bg-white border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-lg hover:border-[#0284c7]/40 hover:-translate-y-0.5"
                      } ${selectedResource?.id === res.id ? "ring-2 ring-[#0284c7] border-[#0284c7]" : ""
                      }`}
                  >
                    {/* Bookmark Button for Syllabus Card */}
                    {isSyllabusCard && (
                      <button
                        onClick={handleToggleSyllabusBookmark}
                        className={`absolute top-3 right-3 w-7 h-7 rounded-lg flex items-center justify-center transition-all z-10 cursor-pointer ${
                          syllabusIsBookmarked
                            ? "text-[#0284c7] bg-sky-50 dark:bg-sky-950/70"
                            : "text-slate-300 dark:text-slate-600 hover:text-[#0284c7] hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                        title={syllabusIsBookmarked ? "Remove bookmark" : "Save syllabus to bookmarks"}
                      >
                        <svg className="w-4 h-4" fill={syllabusIsBookmarked ? "currentColor" : "none"} viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                        </svg>
                      </button>
                    )}

                    <div className="flex flex-col items-center w-full">
                      <div className="w-12 h-12 rounded-xl bg-sky-50  border border-sky-100 dark:border-sky-900/40 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-200">
                        {res.icon}
                      </div>

                      <h2
                        className={`text-base font-bold tracking-tight transition-colors ${isDarkMode
                          ? "text-white group-hover:text-[#38bdf8]"
                          : "text-slate-800 group-hover:text-[#0284c7]"
                          }`}
                      >
                        {res.name}
                      </h2>

                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 line-clamp-1">
                        {res.subtitle}
                      </p>
                    </div>

                    {/* Action Section on the Card */}
                    <div className="mt-4 w-full flex items-center justify-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] group-hover:underline">
                        {res.actionText}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </main>
        </div>

        {/* ─── PYQ & Unit-Wise Important Materials List Modal ─── */}
        {activeListCategory && (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-fade-in">
            <div
              className={`w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border ${
                isDarkMode
                  ? "bg-slate-900 border-slate-800 text-slate-100"
                  : "bg-white border-slate-100 text-slate-800"
              }`}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-[#0284c7] dark:text-sky-300">
                    {subject.code} • {branch.code}
                  </span>
                  <h3 className="text-base sm:text-lg font-bold mt-1">
                    {activeListCategory === "pyq"
                      ? "Previous Year Question Papers (PYQ)"
                      : "Unit-Wise Important Topics"}
                  </h3>
                </div>
                <button
                  onClick={() => setActiveListCategory(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Close"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {(() => {
                  const list = activeListCategory === "pyq" ? pyqMaterials : importantMaterials;
                  const bookmarkType = activeListCategory === "pyq" ? "pyq" : "important";
                  const categoryLabel =
                    activeListCategory === "pyq" ? "PYQ Paper" : "Important Questions";

                  if (listLoader.showLoader || loadingMaterials) {
                    return (
                      <ViewerLoader
                        overlay={false}
                        progress={listLoader.progress}
                        title={
                          activeListCategory === "pyq"
                            ? "Loading PYQ Papers..."
                            : "Loading Important Questions..."
                        }
                        subtitle={`Fetching ${subject.code} (${branch.code}) from database...`}
                      />
                    );
                  }

                  if (materialsError) {
                    return (
                      <div className="py-10 text-center space-y-3">
                        <p className="text-xs text-rose-500">{materialsError}</p>
                        <button
                          onClick={loadSubjectMaterials}
                          className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0284c7] text-white cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    );
                  }

                  if (list.length === 0) {
                    return (
                      <div className="py-12 text-center">
                        <p className="text-sm font-bold">
                          No {activeListCategory === "pyq" ? "PYQ papers" : "important topic guides"} uploaded yet
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Uploaded materials for {subject.code} ({branch.code}) will appear here automatically.
                        </p>
                      </div>
                    );
                  }

                  const LIST_PAGE_SIZE = 10;
                  const totalListPages = Math.max(1, Math.ceil(list.length / LIST_PAGE_SIZE));
                  const safeListPage = Math.min(listPage, totalListPages);
                  const pagedList = list.slice(
                    (safeListPage - 1) * LIST_PAGE_SIZE,
                    safeListPage * LIST_PAGE_SIZE
                  );

                  return (
                    <>
                      {pagedList.map((mat) => {
                        const bmId = `mat-${mat._id}`;
                        const bookmarked = isBookmarked(bmId);
                        return (
                          <div
                            key={mat._id}
                            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                              isDarkMode
                                ? "bg-slate-800/50 border-slate-700/70 hover:border-[#0284c7]/50"
                                : "bg-slate-50/70 border-slate-200/80 hover:border-[#0284c7]/40"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-sm font-bold truncate">{mat.title}</h4>
                                {mat.year && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400">
                                    {mat.year}
                                  </span>
                                )}
                                {mat.unitNumber && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-500">
                                    {mat.unitNumber}
                                  </span>
                                )}
                              </div>
                              {mat.description && (
                                <p className="text-xs text-slate-400 mt-1 line-clamp-2">{mat.description}</p>
                              )}
                              <p className="text-[11px] text-slate-400 mt-1.5">
                                {mat.author || "EduVault"} • {mat.file?.pagesCount || 1} page
                                {(mat.file?.pagesCount || 1) > 1 ? "s" : ""}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={(e) =>
                                  handleToggleMaterialBookmark(mat, bookmarkType, categoryLabel, e)
                                }
                                className={`p-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                                  bookmarked
                                    ? "bg-sky-500/15 border-sky-500/40 text-[#0284c7]"
                                    : "border-slate-300 dark:border-slate-600 text-slate-400 hover:text-[#0284c7]"
                                }`}
                                title={bookmarked ? "Remove bookmark" : "Bookmark"}
                              >
                                <svg
                                  className="w-4 h-4"
                                  fill={bookmarked ? "currentColor" : "none"}
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                    d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                                  />
                                </svg>
                              </button>

                              <button
                                onClick={(e) => handleDownloadMaterial(mat, `${mat.title || subject.code}.pdf`, e)}
                                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                Download
                              </button>

                              <button
                                onClick={() => openMaterialInViewer(mat)}
                                className="px-3.5 py-2 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold cursor-pointer"
                              >
                                View PDF
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {totalListPages > 1 && (
                        <div className="pt-3 flex items-center justify-between border-t border-slate-200/70 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setListPage((p) => Math.max(1, p - 1))}
                            disabled={safeListPage <= 1}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                          >
                            ← Prev
                          </button>
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            Page {safeListPage} of {totalListPages} ({list.length} items)
                          </span>
                          <button
                            type="button"
                            onClick={() => setListPage((p) => Math.min(totalListPages, p + 1))}
                            disabled={safeListPage >= totalListPages}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0284c7] text-white disabled:opacity-40 cursor-pointer"
                          >
                            Next →
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ─── In-App PDF Viewer Modal (Syllabus / PYQ / Important) ─── */}
        {showPdfViewer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/75 backdrop-blur-sm animate-fade-in">
            <div
              className={`w-full max-w-5xl h-[90dvh] sm:h-[92vh] flex flex-col rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border ${isDarkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-100 text-slate-800"
                }`}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-2 px-3 sm:px-6 py-3 sm:py-3.5 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-slate-50/70 dark:bg-slate-900/70">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 overflow-hidden">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-sky-50 dark:bg-sky-950/70 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-[#0284c7] shrink-0">
                    <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div className="min-w-0 truncate">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-[#0284c7] dark:text-sky-300">
                        {subject.code || "PDF"}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold truncate">
                        {viewerMaterial?.title || (pendingSyllabusViewer ? `${subject.code || ""} Syllabus` : subject.name || "Document PDF")}
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {university.code} • {course.code} • {branch.code} • {semester.name}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {viewerMaterial?.resourceType === "syllabus" && (
                    <button
                      onClick={handleToggleSyllabusBookmark}
                      className={`p-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${syllabusIsBookmarked
                        ? "bg-[#e0f2fe] text-[#0284c7] border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800"
                        : "border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      title={syllabusIsBookmarked ? "Remove Bookmark" : "Bookmark Syllabus"}
                    >
                      <svg className="w-4 h-4" fill={syllabusIsBookmarked ? "currentColor" : "none"} viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                      </svg>
                    </button>
                  )}

                  {activeViewerUrl && (
                    <>
                      {/* Open in New Tab */}
                      <button
                        onClick={() => {
                          window.open(activeViewerUrl, "_blank", "noopener,noreferrer");
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Open in new window"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        <span>New Tab</span>
                      </button>

                      {/* Download PDF */}
                      <button
                        onClick={(e) =>
                          handleDownloadMaterial(
                            viewerMaterial,
                            `${(subject?.code || "Document").replace("-", "")}.pdf`,
                            e
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0284c7] hover:bg-[#0369a1] text-white transition-all shadow-sm cursor-pointer"
                        title="Download PDF"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                        <span className="hidden sm:inline">Download</span>
                      </button>
                    </>
                  )}

                  {/* Close Button */}
                  <button
                    onClick={() => {
                      setShowPdfViewer(false);
                      setViewerMaterial(null);
                      setPendingSyllabusViewer(false);
                      setIframeLoaded(false);
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ml-1"
                    title="Close PDF Viewer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Modal Body / PDF Frame Container */}
              <div className="relative flex-1 w-full h-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
                {viewerLoader.showLoader && (
                  <ViewerLoader
                    progress={viewerLoader.progress}
                    title={
                      pendingSyllabusViewer || viewerMaterial?.resourceType === "syllabus"
                        ? "Loading Syllabus PDF..."
                        : viewerMaterial?.resourceType === "pyq"
                        ? "Loading PYQ Paper..."
                        : viewerMaterial?.resourceType === "unit-wise-important"
                        ? "Loading Important Questions..."
                        : "Loading Document PDF..."
                    }
                    subtitle={
                      pendingSyllabusViewer
                        ? `Fetching ${subject.code || "subject"} syllabus from database...`
                        : `Fetching ${viewerMaterial?.title || subject.code || "document"}...`
                    }
                  />
                )}

                {!viewerLoader.showLoader && !activeViewerUrl && !pendingSyllabusViewer && (
                  <div className="h-full flex flex-col items-center justify-center p-6 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <h4 className="text-sm font-bold">
                      {materialsError ? "Failed to load syllabus" : "Syllabus PDF not uploaded yet"}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 max-w-md">
                      {materialsError || `Syllabus PDF hasn't been uploaded yet for ${subject?.code || "this subject"}.`}
                    </p>
                  </div>
                )}

                {activeViewerUrl && (
                  <div
                    className={`w-full h-full transition-opacity duration-300 ${
                      viewerLoader.showLoader ? "opacity-0" : "opacity-100"
                    }`}
                  >
                    <Suspense
                      fallback={
                        <ViewerLoader
                          progress={85}
                          title="Preparing PDF Viewer..."
                          subtitle="Loading document renderer..."
                        />
                      }
                    >
                      <PaginatedPdfViewer
                        key={`${viewerSession}-${activeViewerUrl}`}
                        url={activeViewerUrl}
                        materialId={viewerMaterial?._id}
                        title={viewerMaterial?.title || `${subject.code || "Subject"} PDF`}
                        isDarkMode={isDarkMode}
                        defaultPagesPerPart={10}
                        onLoadComplete={() => setIframeLoaded(true)}
                      />
                    </Suspense>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── Guest Sign-Up Prompt Modal ─── */}
        <GuestSignInModal
          isOpen={showGuestModal}
          onClose={() => {
            setShowGuestModal(false);
            setPendingResource(null);
          }}
          resourceName={pendingResource?.name}
          isDarkMode={isDarkMode}
          onSuccess={() => {
            if (pendingResource) {
              const res = pendingResource;
              setPendingResource(null);
              openResource(res);
            }
          }}
        />

        {/* ─── Toast Notification ─── */}
        {toastMessage && (
          <div className="fixed bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2 bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold animate-bounce max-w-[calc(100vw-2rem)]">
            <svg className="w-4 h-4 shrink-0 text-emerald-400 dark:text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
            </svg>
            <span className="truncate">{toastMessage}</span>
          </div>
        )}
      </div>
    );
  }
