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

const normalizeUnitToken = (val) =>
  String(val || "")
    .toLowerCase()
    .replace(/\bunit\b/g, "")
    .replace(/\biii\b/g, "3")
    .replace(/\bii\b/g, "2")
    .replace(/\biv\b/g, "4")
    .replace(/\bv\b/g, "5")
    .replace(/\bi\b/g, "1")
    .replace(/[^a-z0-9]/g, "");

export default function Unit({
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
  onNavigateToResources,
  onNavigateToSettings,
  onNavigateToFeedback,
  onNavigateToBookmark,
  onNavigateToHome,
  onSelectUnit,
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
  const [activeUnit, setActiveUnit] = useState(null);
  const [unitMaterials, setUnitMaterials] = useState([]);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [activeUnitOptions, setActiveUnitOptions] = useState([]);
  const [activeMaterial, setActiveMaterial] = useState(null);
  const [activePdfUrl, setActivePdfUrl] = useState("");
  const [showPdfViewer, setShowPdfViewer] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [viewerSession, setViewerSession] = useState(0);
  const [pendingUnitResolve, setPendingUnitResolve] = useState(false);
  const [materialsProgress, setMaterialsProgress] = useState(0);
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkCount());
  const [toastMessage, setToastMessage] = useState("");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [pendingUnit, setPendingUnit] = useState(null);
  const [pendingMaterialId, setPendingMaterialId] = useState(null);
  const prevSubjectCodeRef = useRef(subject?.code);
  const loadedSubjectCodeRef = useRef("");

  useEffect(() => {
    const handleBookmarkChange = () => setBookmarkCount(getBookmarkCount());
    window.addEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
    return () => window.removeEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
  }, []);

  useEffect(() => {
    if (!subject?.code) return;
    const requestedCode = subject.code;
    setLoadingUnits(true);
    setMaterialsProgress(0);
    getMaterials(
      {
        subjectCode: requestedCode,
        branch: branch?.code,
        resourceType: "handwritten-notes",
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
        setUnitMaterials(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {
        loadedSubjectCodeRef.current = requestedCode;
        setUnitMaterials([]);
      })
      .finally(() => setLoadingUnits(false));
  }, [subject?.code, branch?.code]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 2800);
  };

  const getMaterialsForUnit = (unit) => {
    const unitNumTok = normalizeUnitToken(unit.number);
    const unitIdTok = normalizeUnitToken(unit.id);
    const exact = unitMaterials.filter((m) => {
      const mIdTok = normalizeUnitToken(m.unitId);
      const mNumTok = normalizeUnitToken(m.unitNumber);
      return (mIdTok && (mIdTok === unitIdTok || mIdTok === unitNumTok)) ||
        (mNumTok && (mNumTok === unitNumTok || mNumTok === unitIdTok));
    });
    if (exact.length > 0) return exact;
    return unitMaterials.filter((m) => !m.unitNumber && !m.unitId);
  };

  const selectMaterialInModal = (mat, bumpSession = true) => {
    const safeUrl = isSafeHttpUrl(mat?.file?.url) ? mat.file.url : "";
    setActiveMaterial(mat);
    setActivePdfUrl(safeUrl);
    setIframeLoaded(!safeUrl);
    if (bumpSession) {
      setViewerSession((prev) => prev + 1);
    }
    if (mat?._id) {
      recordMaterialView(mat._id).catch(() => {});
    }
  };

  const openUnitPdf = (unit) => {
    setActiveUnit(unit);
    if (onSelectUnit) {
      onSelectUnit(unit);
    }

    setViewerSession((prev) => prev + 1);

    if (loadingUnits || loadedSubjectCodeRef.current !== subject?.code) {
      setPendingUnitResolve(true);
      setActiveUnitOptions([]);
      setActiveMaterial(null);
      setActivePdfUrl("");
      setIframeLoaded(false);
      setShowPdfViewer(true);
      return;
    }

    setPendingUnitResolve(false);
    const matches = getMaterialsForUnit(unit);
    setActiveUnitOptions(matches);

    if (matches.length === 0) {
      setActiveMaterial(null);
      setActivePdfUrl("");
      setIframeLoaded(true);
      setShowPdfViewer(true);
      return;
    }

    selectMaterialInModal(matches[0], false);
    setShowPdfViewer(true);
  };

  useEffect(() => {
    if (!pendingUnitResolve || loadingUnits || loadedSubjectCodeRef.current !== subject?.code || !showPdfViewer || !activeUnit) return;
    setPendingUnitResolve(false);
    const matches = getMaterialsForUnit(activeUnit);
    setActiveUnitOptions(matches);
    if (matches.length === 0) {
      setActiveMaterial(null);
      setActivePdfUrl("");
      setIframeLoaded(true);
      return;
    }
    selectMaterialInModal(matches[0], false);
  }, [pendingUnitResolve, loadingUnits, showPdfViewer, activeUnit, unitMaterials]);

  const isUnitViewerLoaded = !pendingUnitResolve && (!activePdfUrl || iframeLoaded);
  const viewerLoader = useLoadingProgress({
    active: showPdfViewer && (pendingUnitResolve || Boolean(activePdfUrl)),
    isLoaded: isUnitViewerLoaded,
    externalProgress: pendingUnitResolve ? materialsProgress : 0,
    sessionKey: viewerSession,
  });

  const handleOpenUnitPdf = (unit) => {
    if (!user) {
      setPendingUnit(unit);
      try {
        sessionStorage.setItem(
          "eduvault_pending_guest_action",
          JSON.stringify({ page: "unit", subjectCode: subject?.code, unitId: unit.id })
        );
      } catch (_) {}
      setShowGuestModal(true);
      return;
    }
    openUnitPdf(unit);
  };

  useEffect(() => {
    if (!user || loadingUnits) return;
    try {
      const raw = sessionStorage.getItem("eduvault_pending_guest_action");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.page === "unit" && parsed?.subjectCode === subject?.code && parsed?.unitId) {
        sessionStorage.removeItem("eduvault_pending_guest_action");
        const subjectUnits = rgpvUnitsMap[subject?.code?.toUpperCase()] || [];
        const match = subjectUnits.find((u) => u.id === parsed.unitId);
        if (match) openUnitPdf(match);
      }
    } catch (_) {}
  }, [user, loadingUnits, subject?.code]);

  // Handle direct deep-link query params (?unit=u1&materialId=...) from global search
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const unitParam = params.get("unit");
    const materialIdParam = params.get("materialId");

    if (prevSubjectCodeRef.current !== subject?.code) {
      prevSubjectCodeRef.current = subject?.code;
      if (!unitParam && !materialIdParam) {
        setShowPdfViewer(false);
        setActiveUnit(null);
        setActiveMaterial(null);
      }
    }

    if (!unitParam && !materialIdParam) return;

    params.delete("unit");
    params.delete("materialId");
    const nextSearch = params.toString();
    navigate(
      nextSearch ? `${location.pathname}?${nextSearch}` : location.pathname,
      { replace: true }
    );

    if (materialIdParam) {
      setPendingMaterialId(materialIdParam);
    }

    const subjectUnits = rgpvUnitsMap[subject?.code?.toUpperCase()] || [
      { id: "u1", number: "UNIT I", name: "Fundamentals & Core Concepts", topics: "" },
      { id: "u2", number: "UNIT II", name: "Methods & Algorithmic Analysis", topics: "" },
      { id: "u3", number: "UNIT III", name: "Intermediate Systems & Applications", topics: "" },
      { id: "u4", number: "UNIT IV", name: "Advanced Optimization & Design", topics: "" },
      { id: "u5", number: "UNIT V", name: "Emerging Technologies & Case Studies", topics: "" },
    ];
    const unitToken = normalizeUnitToken(unitParam);
    const matchedUnit =
      subjectUnits.find(
        (u) =>
          normalizeUnitToken(u.id) === unitToken ||
          normalizeUnitToken(u.number) === unitToken
      ) || subjectUnits[0];

    if (matchedUnit) {
      handleOpenUnitPdf(matchedUnit);
    }
  }, [location.search, location.pathname, subject?.code]);

  useEffect(() => {
    if (!pendingMaterialId || loadingUnits || loadedSubjectCodeRef.current !== subject?.code || !user) return;
    const targetMat = unitMaterials.find((m) => m._id === pendingMaterialId);
    setPendingMaterialId(null);
    if (targetMat) {
      selectMaterialInModal(targetMat);
    }
  }, [pendingMaterialId, loadingUnits, unitMaterials, user, subject?.code]);

  const handleDownloadActiveUnitPdf = async () => {
    if (!activeUnit || !isSafeHttpUrl(activePdfUrl)) {
      showToast("No uploaded PDF is available for this unit yet.");
      return;
    }
    const cleanSubjectCode = (subject?.code || "Subject").replace("-", "");
    const fileName =
      activeMaterial?.file?.fileName ||
      `${cleanSubjectCode}_${activeUnit.number.replace(/\s+/g, "_")}_Notes.pdf`;
    showToast(`Downloading ${fileName}...`);
    if (activeMaterial?._id) {
      recordMaterialDownload(activeMaterial._id).catch(() => {});
    }
    await downloadPdfFile(activePdfUrl, fileName);
  };

  const handleToggleActiveUnitBookmark = () => {
    if (!activeUnit) return;
    if (!isSafeHttpUrl(activePdfUrl)) {
      showToast("Cannot bookmark before notes PDF is uploaded.");
      return;
    }
    const bookmarkId = `${subject?.code || subject?.id || "BT101"}-${activeUnit.id}-notes`;
    const itemToSave = {
      id: bookmarkId,
      type: "notes",
      categoryLabel: "Handwritten Notes",
      title: activeMaterial?.title || `${subject?.code ? `${subject.code} ` : ""}${activeUnit.number}: ${activeUnit.name}`,
      subject: subject?.name || "",
      subjectCode: subject?.code || "",
      semester: semester?.name || "",
      branch: branch?.code || "",
      university: university?.code || "",
      unit: activeUnit.number,
      description: activeUnit.topics,
      fileUrl: activePdfUrl,
      materialId: activeMaterial?._id || null,
      date: "Saved",
    };
    const result = toggleBookmark(itemToSave);
    setBookmarkCount(getBookmarkCount());
    showToast(
      result.bookmarked
        ? `Saved "${activeUnit.number} Notes" to Bookmarks!`
        : `Removed "${activeUnit.number} Notes" from Bookmarks`
    );
  };

  // Resolve units for currently selected subject code or fallback
  const subjectKey = subject?.code?.toUpperCase();
  const currentUnits = rgpvUnitsMap[subjectKey] || [
    { id: "u1", number: "UNIT I", name: "Fundamentals & Core Concepts", topics: "Basic definitions, Introduction, Mathematical foundations, Core theorems and architecture" },
    { id: "u2", number: "UNIT II", name: "Methods & Algorithmic Analysis", topics: "Key algorithmic techniques, Methodologies, Mathematical formulations, Practical structures" },
    { id: "u3", number: "UNIT III", name: "Intermediate Systems & Applications", topics: "Detailed system design, Standard methods, Real-world applications and structural models" },
    { id: "u4", number: "UNIT IV", name: "Advanced Optimization & Design", topics: "Advanced design patterns, Performance optimization, Analytical frameworks and evaluation" },
    { id: "u5", number: "UNIT V", name: "Emerging Technologies & Case Studies", topics: "Current industry trends, Case studies, Advanced implementations and standard practices" },
  ];

  const filteredUnits = currentUnits.filter((u) =>
    u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.number.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.topics.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
        searchPlaceholder={`Search units in ${subject.code || "subject"} (e.g. Unit I, Water, Trees)...`}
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
              label: "Back to Resources",
              onClick: onNavigateToResources,
              primary: true,
            },
            {
              label: "Back to Subjects",
              onClick: onNavigateToSubject,
              primary: false,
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
            <button
              onClick={onNavigateToResources}
              className="text-slate-600 dark:text-slate-300 font-semibold hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
            >
              Resources
            </button>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="bg-[#e0f2fe] text-[#0284c7] font-bold px-3 py-1 rounded-full shadow-sm shrink-0">
              Handwritten Notes
            </span>
          </div>

          {/* Selected Path Banner Pill */}
          {/* <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 dark:border-sky-900/50 bg-[#e0f2fe]/60 px-3.5 sm:px-4 py-1.5 mb-6 text-xs text-[#0284c7] font-semibold max-w-full truncate">
            <span className="w-2 h-2 rounded-full bg-[#0284c7] animate-pulse shrink-0" />
            <span className="truncate">
              {university.code} • {course.code} • {branch.code} • {semester.name} • {subject.code ? `${subject.code} - ` : ""}{subject.name} • Handwritten Notes
            </span>
          </div> */}

          {/* Section Heading */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                Select Unit
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Choose a unit to view handwritten notes and study material.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={onNavigateToResources}
                className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm hover:border-[#0284c7] hover:bg-[#e0f2fe]/30 dark:hover:bg-slate-800 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4 text-[#0284c7] transition-transform duration-200 group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>Back to Resources</span>
              </button>
            </div>
          </div>

          {/* Guest Access Gate or Unit Cards Grid */}
          {!user ? (
            <div
              className={`max-w-lg rounded-2xl p-6 sm:p-8 border text-center mx-auto my-6 ${
                isDarkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-100 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
              }`}
            >
              <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-sky-50 dark:bg-sky-950/70 border border-sky-200/70 dark:border-sky-800/70 flex items-center justify-center text-[#0284c7]">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
              </div>
              <h2 className={`text-lg font-bold ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                Sign up with Google to view Handwritten Notes
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                As a guest, you can preview available resource options. Sign up with Google to open unit-wise notes and PDFs.
              </p>
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowGuestModal(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0284c7] hover:bg-[#0369a1] shadow-md shadow-[#0284c7]/20 transition-all cursor-pointer"
                >
                  <span>Sign up with Google</span>
                </button>
                <button
                  type="button"
                  onClick={onNavigateToResources}
                  className={`w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    isDarkMode
                      ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Back to Resources
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Empty search state */}
              {filteredUnits.length === 0 && (
                <div className={`p-12 text-center rounded-2xl border ${isDarkMode ? "bg-slate-900/50 border-slate-800" : "bg-white border-slate-100"}`}>
                  <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No units match "{searchQuery}"</h3>
                  <p className="text-xs text-slate-400 mt-1">Try searching with a different unit keyword.</p>
                  <button
                    onClick={() => setSearchQuery("")}
                    className="mt-4 px-4 py-2 bg-[#0284c7] text-white text-xs font-semibold rounded-xl hover:bg-[#0369a1] transition-all cursor-pointer"
                  >
                    Clear Search
                  </button>
                </div>
              )}

              {/* ─── Unit Cards Grid (Medium Card Size with Unit Number & Exact Name) ─── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 max-w-5xl">
                {filteredUnits.map((u) => {
                  const unitDocs = getMaterialsForUnit(u);
                  const primaryDoc = unitDocs[0] || null;
                  const bookmarkId = `${subject?.code || subject?.id || "BT101"}-${u.id}-notes`;
                  const bookmarked = isBookmarked(bookmarkId);

                  const handleToggleUnitBookmark = (e) => {
                    e.stopPropagation();
                    if (!user) {
                      setPendingUnit(null);
                      setShowGuestModal(true);
                      return;
                    }
                    const docUrl = isSafeHttpUrl(primaryDoc?.file?.url) ? primaryDoc.file.url : "";
                    if (!docUrl) {
                      showToast(`Notes for ${u.number} haven't been uploaded yet.`);
                      return;
                    }
                    const itemToSave = {
                      id: bookmarkId,
                      type: "notes",
                      categoryLabel: "Handwritten Notes",
                      title: primaryDoc?.title || `${subject?.code ? `${subject.code} ` : ""}${u.number}: ${u.name}`,
                      subject: subject?.name || "",
                      subjectCode: subject?.code || "",
                      semester: semester?.name || "",
                      branch: branch?.code || "",
                      university: university?.code || "",
                      unit: u.number,
                      description: u.topics,
                      fileUrl: docUrl,
                      materialId: primaryDoc?._id || null,
                      date: "Saved",
                    };

                    const result = toggleBookmark(itemToSave);
                    setBookmarkCount(getBookmarkCount());
                    showToast(
                      result.bookmarked
                        ? `Saved "${u.number} Notes" to Bookmarks!`
                        : `Removed "${u.number} Notes" from Bookmarks`
                    );
                  };

                  return (
                    <div
                      key={u.id}
                      onClick={() => handleOpenUnitPdf(u)}
                      className={`group relative rounded-2xl p-6 border transition-all duration-200 flex flex-col items-center justify-between text-center cursor-pointer min-h-[160px] ${isDarkMode
                          ? "bg-slate-900 border-slate-800 hover:border-[#0284c7]/50 hover:bg-slate-800/80"
                          : "bg-white border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-lg hover:border-[#0284c7]/40 hover:-translate-y-0.5"
                        } ${activeUnit?.id === u.id && showPdfViewer ? "ring-2 ring-[#0284c7] border-[#0284c7]" : ""
                        }`}
                    >
                      {/* Bookmark Button in Top Right */}
                      <button
                        onClick={handleToggleUnitBookmark}
                        className={`absolute top-3 right-3 w-7 h-7 rounded-lg flex items-center justify-center transition-all ${bookmarked
                            ? "text-[#0284c7] bg-sky-50 dark:bg-sky-950/70"
                            : "text-slate-300 dark:text-slate-600 hover:text-[#0284c7] hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        title={bookmarked ? "Remove bookmark" : "Save bookmark"}
                      >
                        <svg className="w-4 h-4" fill={bookmarked ? "currentColor" : "none"} viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                        </svg>
                      </button>

                      <div className="flex flex-col items-center w-full">
                        <span className="text-[11px] font-black tracking-wider uppercase text-[#0284c7] bg-sky-50 dark:text-sky-300 px-3 py-1 rounded-md border border-sky-200/60 dark:border-sky-800/60 mb-2.5">
                          {u.number}
                        </span>

                        <h2
                          className={`text-base font-bold tracking-tight transition-colors line-clamp-2 ${isDarkMode
                              ? "text-white group-hover:text-[#38bdf8]"
                              : "text-slate-800 group-hover:text-[#0284c7]"
                            }`}
                        >
                          {u.name}
                        </h2>

                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                          {u.topics}
                        </p>
                      </div>

                      {/* Text-only View PDF Action */}
                      <div className="mt-4 w-full flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            unitDocs.length > 0
                              ? "bg-emerald-500/10 text-emerald-500"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                          }`}
                        >
                          {loadingUnits
                            ? "Checking..."
                            : unitDocs.length > 0
                            ? `${unitDocs.length} PDF${unitDocs.length > 1 ? "s" : ""}`
                            : "Not uploaded"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] group-hover:underline">
                          View PDF →
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>

      {/* ─── In-App Handwritten Notes PDF Viewer Modal with Loading Effect ─── */}
      {showPdfViewer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div
            className={`w-full max-w-5xl h-[90dvh] sm:h-[92vh] flex flex-col rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border ${isDarkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-100 text-slate-800"
              }`}
          >
            {/* Modal Header */}
            <div className="flex flex-col gap-2 px-3 sm:px-6 py-3 sm:py-3.5 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-slate-50/70 dark:bg-slate-900/70">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 overflow-hidden">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-sky-50 dark:bg-sky-950/70 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-[#0284c7] shrink-0">
                    <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div className="min-w-0 truncate">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-[#0284c7] dark:text-sky-300">
                        {activeUnit?.number || "PDF"}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold truncate">
                        {activeMaterial?.title || activeUnit?.name || `${subject?.code || "Subject"} Handwritten Notes`}
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {subject?.code} • {subject?.name} • {university?.code} • {semester?.name}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {activePdfUrl && (
                    <>
                      {/* Bookmark Toggle */}
                      <button
                        onClick={handleToggleActiveUnitBookmark}
                        className={`p-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          activeUnit && isBookmarked(`${subject?.code || subject?.id || "BT101"}-${activeUnit.id}-notes`)
                            ? "bg-[#e0f2fe] text-[#0284c7] border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800"
                            : "border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                        title={
                          activeUnit && isBookmarked(`${subject?.code || subject?.id || "BT101"}-${activeUnit.id}-notes`)
                            ? "Remove Bookmark"
                            : "Bookmark this Unit"
                        }
                      >
                        <svg
                          className="w-4 h-4"
                          fill={activeUnit && isBookmarked(`${subject?.code || subject?.id || "BT101"}-${activeUnit.id}-notes`) ? "currentColor" : "none"}
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                        </svg>
                      </button>

                      {/* Open in New Tab */}
                      <button
                        onClick={() => {
                          if (isSafeHttpUrl(activePdfUrl)) {
                            window.open(activePdfUrl, "_blank", "noopener,noreferrer");
                          }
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
                        onClick={handleDownloadActiveUnitPdf}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0284c7] hover:bg-[#0369a1] text-white transition-all shadow-sm cursor-pointer"
                        title="Download Handwritten Notes PDF"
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
                      setPendingUnitResolve(false);
                      setIframeLoaded(false);
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ml-1"
                    title="Close PDF Viewer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {activeUnitOptions.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
                  {activeUnitOptions.map((opt) => (
                    <button
                      key={opt._id}
                      onClick={() => selectMaterialInModal(opt)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                        activeMaterial?._id === opt._id
                          ? "bg-[#0284c7] border-[#0284c7] text-white"
                          : "border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      }`}
                    >
                      {opt.title}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Body / PDF Frame Container */}
            <div className="relative flex-1 w-full h-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
              {viewerLoader.showLoader && (
                <ViewerLoader
                  progress={viewerLoader.progress}
                  title="Loading Handwritten Notes PDF..."
                  subtitle={
                    pendingUnitResolve
                      ? `Fetching ${activeUnit?.number || "Unit"} notes from database...`
                      : `Fetching ${activeUnit?.number || "Unit"} study notes...`
                  }
                />
              )}

              {!pendingUnitResolve && !activePdfUrl ? (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <h4 className="text-sm font-bold">Notes not uploaded yet for {activeUnit?.number}</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-md">
                    An admin has not uploaded handwritten notes for {subject?.code} — {activeUnit?.number} yet. Please check back soon.
                  </p>
                </div>
              ) : activePdfUrl ? (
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
                      key={`${viewerSession}-${activePdfUrl}`}
                      url={activePdfUrl}
                      materialId={activeMaterial?._id}
                      title={`${activeUnit?.number || "Unit"} Notes`}
                      isDarkMode={isDarkMode}
                      defaultPagesPerPart={10}
                      onLoadComplete={() => setIframeLoaded(true)}
                    />
                  </Suspense>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ─── Guest Sign-Up Prompt Modal ─── */}
      <GuestSignInModal
        isOpen={showGuestModal}
        onClose={() => {
          setShowGuestModal(false);
          setPendingUnit(null);
        }}
        resourceName={pendingUnit ? `${pendingUnit.number}: ${pendingUnit.name}` : "Handwritten Notes"}
        isDarkMode={isDarkMode}
        onSuccess={() => {
          if (pendingUnit) {
            const unit = pendingUnit;
            setPendingUnit(null);
            openUnitPdf(unit);
          }
        }}
      />

{/* Toast Notification */ }
{
  toastMessage && (
    <div className="fixed bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2 bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold animate-bounce max-w-[calc(100vw-2rem)]">
      <svg className="w-4 h-4 shrink-0 text-emerald-400 dark:text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
      </svg>
      <span className="truncate">{toastMessage}</span>
    </div>
  )
}
    </div >
  );
}

