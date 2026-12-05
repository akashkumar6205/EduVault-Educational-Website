import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { getBookmarkCount } from "../utils/bookmarkStorage";
import rgpvLogo from "../assets/rgpv-logo.jpg";
import AppHeader from "./AppHeader";
import AppSidebar from "./AppSidebar";
import MobileBottomNav from "./MobileBottomNav";

export default function Dashboard({
  onNavigateToHome,
  onNavigateToSettings,
  onNavigateToCourses,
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
  const [selectedUniversity, setSelectedUniversity] = useState(null);
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkCount());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const updateCount = () => setBookmarkCount(getBookmarkCount());
    window.addEventListener("eduvault_bookmarks_changed", updateCount);
    return () => window.removeEventListener("eduvault_bookmarks_changed", updateCount);
  }, []);

  const universities = [
    {
      id: "rgpv",
      code: "RGPV",
      name: "Rajiv Gandhi Proudyogiki Vishwavidyalaya",
      isAvailable: true,
      accentColor: "#dc2626",
      logoUrl: rgpvLogo,
      logo: (
        <img
          src={rgpvLogo}
          alt="Rajiv Gandhi Proudyogiki Vishwavidyalaya (RGPV)"
          className="w-16 h-16 object-contain"
        />
      ),
    },
  ];

  const filteredUniversities = universities.filter(
    (uni) =>
      uni.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      uni.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleUniversitySelect = (uni) => {
    if (!uni.isAvailable) return;
    setSelectedUniversity(uni);
    if (onNavigateToCourses) {
      onNavigateToCourses(uni);
    }
  };

  return (
    <div className={`min-h-screen ${isDarkMode ? "bg-slate-950 text-slate-100" : "bg-[#f8fafd] text-slate-800"} flex flex-col font-sans transition-colors duration-200`}>
      {/* ─── Top Responsive Navbar ─── */}
      <AppHeader
        onNavigateToDashboard={() => {}}
        onNavigateToHome={onNavigateToHome}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search questions, topics, or units..."
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
        user={user}
        logout={logout}
      />

      {/* ─── Body Layout: Left Sidebar + Main Content ─── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar (Desktop + Mobile Drawer) */}
        <AppSidebar
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          activeTab="dashboard"
          bookmarkCount={bookmarkCount}
          onNavigateToDashboard={() => {}}
          onNavigateToBookmark={onNavigateToBookmark}
          onNavigateToFeedback={onNavigateToFeedback}
          onNavigateToSettings={onNavigateToSettings}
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
                placeholder="Search questions, topics, or units..."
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
          <div className="flex items-center gap-2 text-xs overflow-x-auto no-scrollbar py-1 whitespace-nowrap">
            <span className="bg-[#e0f2fe] text-[#0284c7] font-semibold px-3 py-1 rounded-full shadow-xs shrink-0">
              University
            </span>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Course</span>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Branch</span>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Semester</span>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Subject</span>
            <span className="text-slate-300 shrink-0">›</span>
            <span className="text-slate-400 shrink-0">Resources</span>
          </div>

          {/* Section Heading */}
          <div className="mt-6 sm:mt-8 mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                Select University
              </h1>
              {selectedUniversity && (
                <p className="text-xs text-emerald-600 mt-1 font-medium">
                  Selected: {selectedUniversity.name} ({selectedUniversity.code})
                </p>
              )}
            </div>
            {searchQuery && (
              <span className="text-xs text-slate-400">
                Found {filteredUniversities.length} result(s)
              </span>
            )}
          </div>

          {/* University Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {filteredUniversities.map((uni) => (
              <div
                key={uni.id}
                onClick={() => handleUniversitySelect(uni)}
                className={`group relative rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-all duration-300 min-h-[220px] sm:min-h-[260px] ${isDarkMode
                    ? "bg-slate-900 border border-slate-800"
                    : "bg-white border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)]"
                  } ${uni.isAvailable
                    ? "hover:shadow-xl hover:border-[#0284c7]/40 hover:-translate-y-1 cursor-pointer"
                    : "opacity-90 cursor-not-allowed"
                  } ${selectedUniversity?.id === uni.id
                    ? "ring-2 ring-[#0284c7] border-[#0284c7]"
                    : ""
                  }`}
              >
                {/* Lock icon for unavailable universities */}
                {!uni.isAvailable && (
                  <div className="absolute top-5 right-5 w-6 h-6 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                )}

                {/* University Emblem Container */}
                <div className={`w-20 h-20 rounded-2xl flex items-center justify-center mb-5 p-2 bg-white shadow-xs border border-slate-100 dark:border-slate-800 transition-transform duration-300 ${
                  uni.isAvailable ? "group-hover:scale-105" : ""
                }`}>
                  {uni.logo}
                </div>

                {/* University Short Code */}
                <h2 className={`text-xl font-bold tracking-tight ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                  {uni.code}
                </h2>

                {/* University Full Name */}
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 max-w-[220px] leading-relaxed">
                  {uni.name}
                </p>

                {/* Coming Soon Badge */}
                {!uni.isAvailable && (
                  <div className="mt-6 flex justify-end w-full">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                      COMING SOON
                    </span>
                  </div>
                )}

                {/* Active indicator for RGPV */}
                {uni.isAvailable && (
                  <div className="mt-6 flex justify-center w-full">
                    <span className="text-[11px] font-semibold text-[#0284c7] group-hover:underline flex items-center gap-1">
                      <span>Explore</span>
                      <svg className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                      </svg>
                    </span>
                  </div>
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
        onNavigateToDashboard={() => {}}
        onNavigateToBookmark={onNavigateToBookmark}
        onNavigateToFeedback={onNavigateToFeedback}
        onNavigateToSettings={onNavigateToSettings}
        isDarkMode={isDarkMode}
      />
    </div>
  );
}
