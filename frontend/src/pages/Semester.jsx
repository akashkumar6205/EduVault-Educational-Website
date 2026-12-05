import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { getBookmarkCount } from "../utils/bookmarkStorage";
import AppHeader from "../components/AppHeader";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";

export default function Semester({
  university = { code: "RGPV", name: "Rajiv Gandhi Proudyogiki Vishwavidyalaya" },
  course = { id: "btech", code: "B.Tech", name: "Bachelor of Technology", duration: "4 Years · 8 Semesters" },
  branch = { id: "cse", code: "CSE", name: "Computer Science & Engineering" },
  onNavigateToDashboard,
  onNavigateToCourses,
  onNavigateToBranch,
  onNavigateToSettings,
  onNavigateToFeedback,
  onNavigateToBookmark,
  onNavigateToHome,
  onNavigateToSubject,
  isDarkMode: propIsDarkMode,
  onToggleTheme,
}) {
  const { user, logout } = useAuth();
  const { isDarkMode: ctxDarkMode, toggleTheme: ctxToggleTheme } = useTheme();
  const isDarkMode = propIsDarkMode !== undefined ? propIsDarkMode : ctxDarkMode;
  const toggleTheme = onToggleTheme || ctxToggleTheme;
  const [searchQuery, setSearchQuery] = useState("");
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkCount());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleBookmarkChange = () => setBookmarkCount(getBookmarkCount());
    window.addEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
    return () => window.removeEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
  }, []);
  const [selectedSemester, setSelectedSemester] = useState(null);

  const semesters = [
    { id: 1, name: "Semester 1", isAvailable: true },
    { id: 2, name: "Semester 2", isAvailable: true },
    { id: 3, name: "Semester 3", isAvailable: true },
    { id: 4, name: "Semester 4", isAvailable: true },
    { id: 5, name: "Semester 5", isAvailable: true },
    { id: 6, name: "Semester 6", isAvailable: false },
    { id: 7, name: "Semester 7", isAvailable: false },
    { id: 8, name: "Semester 8", isAvailable: false },
  ];

  const filteredSemesters = semesters.filter((sem) =>
    sem.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    sem.id.toString().includes(searchQuery.trim())
  );

  const handleSemesterSelect = (sem) => {
    if (!sem.isAvailable) return;
    setSelectedSemester(sem);
    if (onNavigateToSubject) {
      onNavigateToSubject(sem);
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
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search semesters (e.g. Semester 1, 4)..."
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
        user={user}
        logout={logout}
        badgeText={`${university?.code} · ${branch?.code}`}
      />

      {/* ─── Body Layout: Left Sidebar + Main Content ─── */}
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
              label: "Back to Branches",
              onClick: onNavigateToBranch,
              primary: true,
            },
            {
              label: "Change Course",
              onClick: onNavigateToCourses,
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
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8 pb-24 md:pb-8">
          {/* Mobile Search Input */}
          <div className="sm:hidden mb-5">
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search semesters (e.g. Semester 1, 4)..."
                className={`w-full pl-10 pr-8 py-2 rounded-full text-xs border transition-all focus:outline-none focus:ring-2 focus:ring-[#0284c7]/30 ${
                  isDarkMode
                    ? "bg-slate-800/80 border-slate-700 text-slate-200 placeholder-slate-400 focus:bg-slate-800"
                    : "bg-white border-slate-200 text-slate-700 placeholder-slate-400 shadow-xs focus:border-[#0284c7]/50"
                }`}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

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
            <span className="bg-[#e0f2fe] text-[#0284c7] font-bold px-3 py-1 rounded-full shadow-xs shrink-0">
              Semester
            </span>
            <span className="text-slate-300 shrink-0">›</span>
            <button
              onClick={() => onNavigateToSubject && onNavigateToSubject(semesters[0])}
              className="text-slate-400 hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
            >
              Subject
            </button>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Resources</span>
          </div>

          {/* Selected Path Banner Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 dark:border-sky-900/50 bg-[#e0f2fe]/60 px-3.5 sm:px-4 py-1.5 mb-6 text-xs text-[#0284c7] font-semibold max-w-full truncate">
            <span className="w-2 h-2 rounded-full bg-[#0284c7] animate-pulse shrink-0" />
            <span className="truncate">
              {university.code} • {course.code} ({course.name}) • {branch.code} ({branch.name})
            </span>
          </div>

          {/* Section Heading */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                Select Semester
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Choose your semester to view syllabus, subject notes, and repeat-topic analysis.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={onNavigateToBranch}
                className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs hover:border-[#0284c7] hover:bg-[#e0f2fe]/30 dark:hover:bg-slate-800 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4 text-[#0284c7] transition-transform duration-200 group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>Back to Branches</span>
              </button>
            </div>
          </div>

          {/* Empty search state */}
          {filteredSemesters.length === 0 && (
            <div className={`p-12 text-center rounded-2xl border ${isDarkMode ? "bg-slate-900/50 border-slate-800" : "bg-white border-slate-100"}`}>
              <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No semesters match "{searchQuery}"</h3>
              <p className="text-xs text-slate-400 mt-1">Try searching by semester number like "1", "Semester 3".</p>
              <button
                onClick={() => setSearchQuery("")}
                className="mt-4 px-4 py-2 bg-[#0284c7] text-white text-xs font-semibold rounded-xl hover:bg-[#0369a1] transition-all cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          )}

          {/* ─── Semester Cards Grid (Medium Card Size) ─── */}
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 max-w-5xl">
            {filteredSemesters.map((sem) => (
              <div
                key={sem.id}
                onClick={() => handleSemesterSelect(sem)}
                className={`group relative rounded-2xl p-4 sm:p-6 border transition-all duration-200 flex flex-col items-center justify-center text-center min-h-[105px] sm:min-h-[125px] ${
                  sem.isAvailable
                    ? isDarkMode
                      ? "bg-slate-900 border-slate-800 hover:border-[#0284c7]/50 hover:bg-slate-850/80 cursor-pointer"
                      : "bg-white border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-lg hover:border-[#0284c7]/40 hover:-translate-y-0.5 cursor-pointer"
                    : isDarkMode
                      ? "bg-slate-900/40 border-slate-800/80 border-dashed cursor-not-allowed opacity-85"
                      : "bg-slate-50/70 border-slate-200/80 border-dashed cursor-not-allowed opacity-90"
                } ${
                  selectedSemester?.id === sem.id ? "ring-2 ring-[#0284c7] border-[#0284c7]" : ""
                }`}
              >
                {/* Lock icon for unavailable semesters (6, 7, 8) */}
                {!sem.isAvailable && (
                  <div className="absolute top-3 right-3 w-6 h-6 rounded-full border border-slate-200 dark:border-slate-700 bg-white  flex items-center justify-center text-slate-400 shadow-xs">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                )}

                <h2
                  className={`text-base sm:text-lg font-bold tracking-tight transition-colors ${
                    sem.isAvailable
                      ? isDarkMode
                        ? "text-white group-hover:text-[#38bdf8]"
                        : "text-slate-800 group-hover:text-[#0284c7]"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {sem.name}
                </h2>

                {/* Coming Soon badge for semesters 6, 7, 8 */}
                {!sem.isAvailable && (
                  <span className="mt-2 text-[10px] font-bold     px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                    <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                    Coming Soon
                  </span>
                )}
              </div>
            ))}
          </div>
        </main>
      </div>

      {/* ─── Mobile Bottom Navigation Bar ─── */}
      <MobileBottomNav
        activeTab="dashboard"
        bookmarkCount={bookmarkCount}
        onNavigateToDashboard={onNavigateToDashboard}
        onNavigateToBookmark={onNavigateToBookmark}
        onNavigateToFeedback={onNavigateToFeedback}
        onNavigateToSettings={onNavigateToSettings}
        isDarkMode={isDarkMode}
      />
    </div>
  );
}
