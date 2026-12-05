import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { getBookmarkCount } from "../utils/bookmarkStorage";
import AppHeader from "../components/AppHeader";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";

export default function Courses({
  university = { code: "RGPV", name: "Rajiv Gandhi Proudyogiki Vishwavidyalaya" },
  onNavigateToDashboard,
  onNavigateToHome,
  onNavigateToSettings,
  onNavigateToBranch,
  onNavigateToFeedback,
  onNavigateToBookmark,
  isDarkMode: propIsDarkMode,
  onToggleTheme,
}) {
  const { user, logout } = useAuth();
  const { isDarkMode: ctxDarkMode, toggleTheme: ctxToggleTheme } = useTheme();
  const isDarkMode = propIsDarkMode !== undefined ? propIsDarkMode : ctxDarkMode;
  const toggleTheme = onToggleTheme || ctxToggleTheme;
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkCount());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleBookmarkChange = () => setBookmarkCount(getBookmarkCount());
    window.addEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
    return () => window.removeEventListener("eduvault_bookmarks_changed", handleBookmarkChange);
  }, []);

  const courses = [
    {
      id: "btech",
      code: "B.Tech",
      name: "Bachelor of Technology",
      duration: "4 Years · 8 Semesters",
      isAvailable: true,
      description:
        "Comprehensive unit-wise handwritten notes, pyq , repeat-topic analysis for all engineering branches.",
      branchesCount: "8 Branches",
      branches: ["CSE", "IT", "ECE", "ME", "CE", "EE", "AI/ML", "Data Science"],
      accentColor: "#0284c7",
      icon: (
        <svg className="w-8 h-8 text-[#0284c7]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l9-5-9-5-9 5 9 5z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14v7" />
        </svg>
      ),
    },
  ];

  const filteredCourses = courses.filter(
    (c) =>
      c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase())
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
        searchPlaceholder="Search courses, branches, or subjects..."
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
        user={user}
        logout={logout}
        badgeText={university?.code}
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
              label: "Change University",
              onClick: onNavigateToDashboard,
              primary: true,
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
                placeholder="Search courses, branches, or subjects..."
                className={`w-full pl-10 pr-8 py-2 rounded-full text-xs border transition-all focus:outline-none focus:ring-2 focus:ring-[#0284c7]/30 ${isDarkMode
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
            <span className="bg-[#e0f2fe] text-[#0284c7] font-bold px-3 py-1 rounded-full shadow-xs shrink-0">
              Course
            </span>
            <span className="text-slate-300 shrink-0">›</span>
            <button
              onClick={() => onNavigateToBranch && onNavigateToBranch(courses[0])}
              className="text-slate-400 hover:text-[#0284c7] transition-colors cursor-pointer shrink-0"
            >
              Branch
            </button>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Semester</span>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Subject</span>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Resources</span>
          </div>

          {/* Selected University Banner Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 dark:border-sky-900/50 bg-[#e0f2fe]/60 px-3.5 sm:px-4 py-1.5 mb-6 text-xs text-[#0284c7] font-semibold max-w-full truncate">
            <span className="w-2 h-2 rounded-full bg-[#0284c7] animate-pulse shrink-0" />
            <span className="truncate">Curriculum for {university.name} ({university.code})</span>
          </div>

          {/* Section Heading */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                Select Course
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Currently showing active degree programs and syllabus for {university.code}.
              </p>
            </div>

            <button
              onClick={onNavigateToDashboard}
              className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs hover:border-[#0284c7] hover:bg-[#e0f2fe]/30 dark:hover:bg-slate-800 transition-all cursor-pointer"
            >
              <svg className="w-4 h-4 text-[#0284c7] transition-transform duration-200 group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span>Back to Universities</span>
            </button>
          </div>

          {/* Courses Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-w-5xl">
            {filteredCourses.map((c) => (
              <div
                key={c.id}
                onClick={() => {
                  if (c.isAvailable) {
                    setSelectedCourse(c.id);
                    if (onNavigateToBranch) {
                      onNavigateToBranch(c);
                    }
                  }
                }}
                className={`relative rounded-2xl p-5 sm:p-7 border transition-all duration-300 flex flex-col justify-between min-h-[230px] sm:min-h-[260px] ${isDarkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-100 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
                  } ${c.isAvailable
                    ? "hover:shadow-xl hover:border-[#0284c7]/50 hover:-translate-y-1 cursor-pointer ring-1 ring-[#0284c7]/20"
                    : "opacity-80 cursor-not-allowed"
                  } ${selectedCourse === c.id ? "ring-2 ring-[#0284c7] border-[#0284c7]" : ""
                  }`}
              >
                {/* Top header row */}
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className={`w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-2xl flex items-center justify-center ${c.isAvailable
                        ? "bg-[#e0f2fe] border border-sky-200"
                        : "bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        }`}>
                        {c.icon}
                      </div>
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-[#0284c7] bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100 dark:border-sky-900/40">
                          {c.duration}
                        </span>
                        <h2 className={`text-lg sm:text-xl font-bold tracking-tight mt-1 ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                          {c.code}
                        </h2>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                          {c.name}
                        </p>
                      </div>
                    </div>

                    {/* Lock or Active Status Badge */}
                    {!c.isAvailable ? (
                      <div className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-500/20 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active Course
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                    {c.description}
                  </p>

                  {/* Available branches tags for B.Tech */}
                  {c.isAvailable && c.branches && (
                    <div className="mb-4">
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        Supported Branches:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {c.branches.map((b) => (
                          <span
                            key={b}
                            className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Action Footer */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">

                  {c.isAvailable ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onNavigateToBranch) {
                          onNavigateToBranch(c);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0284c7] hover:bg-[#0369a1] shadow-md shadow-[#0284c7]/20 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                      <span>Explore Branches</span>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  ) : (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                      COMING SOON
                    </span>
                  )}
                </div>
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
