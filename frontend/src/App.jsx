import { lazy, Suspense, useState, useEffect, useRef, useCallback } from "react";
import {
  Routes,
  Route,
  Navigate,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { RGPV_SUBJECTS_BY_SEMESTER } from "./utils/curriculumData";

const Home = lazy(() => import("./components/Home"));
const Dashboard = lazy(() => import("./components/Dashboard"));
const Bookmark = lazy(() => import("./components/Bookmark"));
const Settings = lazy(() => import("./components/Settings"));
const Courses = lazy(() => import("./pages/courses"));
const Branch = lazy(() => import("./pages/Branch"));
const Semester = lazy(() => import("./pages/Semester"));
const Subject = lazy(() => import("./pages/Subject"));
const Resources = lazy(() => import("./pages/Resources"));
const Unit = lazy(() => import("./pages/Unit"));
const Feedback = lazy(() => import("./pages/Feedback"));
const Admin = lazy(() => import("./pages/Admin"));

const DEFAULT_UNIVERSITY = {
  code: "RGPV",
  name: "Rajiv Gandhi Proudyogiki Vishwavidyalaya",
};

const DEFAULT_COURSE = {
  id: "btech",
  code: "B.Tech",
  name: "Bachelor of Technology",
  duration: "4 Years · 8 Semesters",
};

const DEFAULT_BRANCH = {
  id: "cse",
  code: "CSE",
  name: "Computer Science & Engineering",
};

const DEFAULT_SEMESTER = { id: 1, name: "Semester 1" };

const DEFAULT_SUBJECT = {
  id: "chem",
  code: "BT-101",
  name: "Engineering Chemistry",
};

function BrandSplashFallback({ isDarkMode = false }) {
  return (
    <div
      className="min-h-screen w-full flex items-center justify-center px-4 select-none"
      style={{
        backgroundColor: isDarkMode ? "#020617" : "#ffffff",
        fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
      role="status"
      aria-live="polite"
      aria-label="Loading EduVault"
    >
      <div className="flex flex-col items-center gap-6">
        <div className="flex items-center gap-1 text-5xl sm:text-6xl md:text-7xl tracking-tight leading-none">
          <span className="font-black" style={{ color: isDarkMode ? "#f8fafc" : "#0f172a" }}>
            Edu
          </span>
          <span className="font-extrabold" style={{ color: "#0284c7" }}>
            Vault
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <div
            className="w-5 h-5 rounded-full animate-spin"
            style={{
              border: isDarkMode ? "3px solid #1e293b" : "3px solid #e2e8f0",
              borderTopColor: "#0284c7",
            }}
          />
          <span
            className="text-sm font-semibold tracking-wide"
            style={{ color: isDarkMode ? "#94a3b8" : "#64748b" }}
          >
            Loading...
          </span>
        </div>
      </div>
    </div>
  );
}

const resolveSubjectFromCode = (code, semId) => {
  if (!code) return null;
  const normalized = String(code).trim().toUpperCase();
  const semList = RGPV_SUBJECTS_BY_SEMESTER[Number(semId)] || [];
  let match = semList.find((s) => s.code.toUpperCase() === normalized);
  if (!match) {
    for (const items of Object.values(RGPV_SUBJECTS_BY_SEMESTER)) {
      match = items.find((s) => s.code.toUpperCase() === normalized);
      if (match) break;
    }
  }
  return match
    ? { id: match.code.toLowerCase(), code: match.code, name: match.name }
    : { id: normalized.toLowerCase(), code: normalized, name: normalized };
};

const STORAGE_KEYS = {
  VIEW: "eduvault_current_view",
  PATH: "eduvault_current_path",
  UNIVERSITY: "eduvault_selected_university",
  COURSE: "eduvault_selected_course",
  BRANCH: "eduvault_selected_branch",
  SEMESTER: "eduvault_selected_semester",
  SUBJECT: "eduvault_selected_subject",
};

const ROUTES = {
  HOME: "/",
  DASHBOARD: "/dashboard",
  COURSES: "/dashboard/courses",
  BRANCH: "/dashboard/courses/branch",
  SEMESTER: "/dashboard/courses/branch/semester",
  SUBJECT: "/dashboard/courses/branch/semester/subject",
  RESOURCES: "/dashboard/courses/branch/semester/subject/resources",
  UNIT: "/dashboard/courses/branch/semester/subject/resources/unit",
  BOOKMARK: "/bookmark",
  SETTINGS: "/settings",
  FEEDBACK: "/feedback",
  ADMIN: "/admin",
};

const getStoredItem = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const setStoredItem = (key, value) => {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (err) {
    console.error("Error writing to localStorage", err);
  }
};

function MainApp() {
  const { user, loading } = useAuth();
  const { theme, setTheme, isDarkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const prevAuthRef = useRef({ loading: true, user: null });

  const [selectedUniversity, setSelectedUniversity] = useState(() =>
    getStoredItem(STORAGE_KEYS.UNIVERSITY, DEFAULT_UNIVERSITY)
  );
  const [selectedCourse, setSelectedCourse] = useState(() =>
    getStoredItem(STORAGE_KEYS.COURSE, DEFAULT_COURSE)
  );
  const [selectedBranch, setSelectedBranch] = useState(() =>
    getStoredItem(STORAGE_KEYS.BRANCH, DEFAULT_BRANCH)
  );
  const [selectedSemester, setSelectedSemester] = useState(() =>
    getStoredItem(STORAGE_KEYS.SEMESTER, DEFAULT_SEMESTER)
  );
  const [selectedSubject, setSelectedSubject] = useState(() =>
    getStoredItem(STORAGE_KEYS.SUBJECT, null)
  );

  const navigateTo = useCallback(
    (targetPath, options = {}) => {
      if (!options.replace && `${location.pathname}${location.search}` === targetPath) {
        return;
      }
      navigate(targetPath, {
        ...options,
        state: {
          ...(options.state || {}),
          from: `${location.pathname}${location.search}`,
        },
      });
    },
    [location.pathname, location.search, navigate]
  );

  // Resolve query params synchronously during render so deep links never flash DEFAULT_SUBJECT
  const urlSearchParams = new URLSearchParams(location.search);
  const urlSemId = Number(urlSearchParams.get("sem"));
  const urlSubjectCode = urlSearchParams.get("subject");
  const effectiveSemester =
    Number.isInteger(urlSemId) && urlSemId >= 1 && urlSemId <= 8
      ? { id: urlSemId, name: `Semester ${urlSemId}` }
      : selectedSemester || DEFAULT_SEMESTER;
  const effectiveSubject = urlSubjectCode
    ? resolveSubjectFromCode(urlSubjectCode, effectiveSemester.id)
    : selectedSubject || DEFAULT_SUBJECT;

  // Sync URL query parameters (?sem=&subject=) into state so refreshes/deep links preserve selections
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const semParam = Number(params.get("sem"));
    const subjectParam = params.get("subject");

    if (Number.isInteger(semParam) && semParam >= 1 && semParam <= 8) {
      setSelectedSemester((prev) =>
        prev?.id === semParam ? prev : { id: semParam, name: `Semester ${semParam}` }
      );
    }

    if (subjectParam) {
      const resolved = resolveSubjectFromCode(subjectParam, semParam || selectedSemester?.id);
      if (resolved) {
        setSelectedSubject((prev) => (prev?.code === resolved.code ? prev : resolved));
      }
    }
  }, [location.search]);

  const goBackOr = useCallback(
    (fallbackPath) => {
      const hasHistory =
        typeof window !== "undefined" &&
        typeof window.history?.state?.idx === "number" &&
        window.history.state.idx > 0;

      if (hasHistory && location.state?.from?.split("?")[0] === fallbackPath.split("?")[0]) {
        navigate(-1);
        return;
      }

      navigateTo(fallbackPath);
    },
    [location.state, navigate, navigateTo]
  );

  // Clear any legacy saved deep-route keys so reopening the app starts cleanly on Dashboard
  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.VIEW);
      localStorage.removeItem(STORAGE_KEYS.PATH);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Reset scroll position on internal route changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    setStoredItem(STORAGE_KEYS.UNIVERSITY, selectedUniversity);
  }, [selectedUniversity]);

  useEffect(() => {
    setStoredItem(STORAGE_KEYS.COURSE, selectedCourse);
  }, [selectedCourse]);

  useEffect(() => {
    setStoredItem(STORAGE_KEYS.BRANCH, selectedBranch);
  }, [selectedBranch]);

  useEffect(() => {
    setStoredItem(STORAGE_KEYS.SEMESTER, selectedSemester);
  }, [selectedSemester]);

  useEffect(() => {
    setStoredItem(STORAGE_KEYS.SUBJECT, selectedSubject);
  }, [selectedSubject]);

  // Handle auth state transitions without breaking browser history or direct URL access
  useEffect(() => {
    if (loading) return;

    const prev = prevAuthRef.current;
    const justFinishedInitialLoad = prev.loading;
    const justSignedIn = !prev.loading && !prev.user && Boolean(user);
    const justSignedOut = !prev.loading && Boolean(prev.user) && !user;

    prevAuthRef.current = { loading: false, user };

    if ((justFinishedInitialLoad || justSignedIn) && user) {
      if (location.pathname === ROUTES.HOME && !location.state?.allowHome) {
        navigate(ROUTES.DASHBOARD, { replace: true });
      }
      return;
    }

    if (justSignedOut) {
      try {
        localStorage.removeItem(STORAGE_KEYS.VIEW);
        localStorage.removeItem(STORAGE_KEYS.PATH);
      } catch {
        // Ignore storage errors
      }
      if (location.pathname !== ROUTES.HOME) {
        navigate(ROUTES.HOME, { replace: true });
      }
    }
  }, [user, loading, location.pathname, location.state, navigate]);

  const goHome = useCallback(
    () => navigateTo(ROUTES.HOME, { state: { allowHome: true } }),
    [navigateTo]
  );
  const goDashboard = useCallback(() => navigateTo(ROUTES.DASHBOARD), [navigateTo]);
  const goBookmark = useCallback(() => navigateTo(ROUTES.BOOKMARK), [navigateTo]);
  const goSettings = useCallback(() => navigateTo(ROUTES.SETTINGS), [navigateTo]);
  const goFeedback = useCallback(() => navigateTo(ROUTES.FEEDBACK), [navigateTo]);
  const goAdmin = useCallback(() => navigateTo(ROUTES.ADMIN), [navigateTo]);
  const goCourses = useCallback(
    (uni) => {
      if (uni && typeof uni === "object" && "code" in uni) {
        setSelectedUniversity(uni);
      }
      navigateTo(ROUTES.COURSES);
    },
    [navigateTo]
  );
  const goBranch = useCallback(
    (course) => {
      if (course && typeof course === "object" && "code" in course) {
        setSelectedCourse(course);
      }
      navigateTo(ROUTES.BRANCH);
    },
    [navigateTo]
  );
  const goSemester = useCallback(
    (branch) => {
      if (branch && typeof branch === "object" && "code" in branch) {
        setSelectedBranch(branch);
      }
      navigateTo(ROUTES.SEMESTER);
    },
    [navigateTo]
  );
  const goSubject = useCallback(
    (sem) => {
      const nextSem =
        sem && typeof sem === "object" && "id" in sem
          ? sem
          : selectedSemester || DEFAULT_SEMESTER;
      if (sem && typeof sem === "object" && "id" in sem) {
        setSelectedSemester(sem);
      }
      navigateTo(`${ROUTES.SUBJECT}?sem=${nextSem.id}`);
    },
    [navigateTo, selectedSemester]
  );
  const goResources = useCallback(
    (subject) => {
      const targetSub =
        subject && typeof subject === "object" && "code" in subject
          ? subject
          : selectedSubject;
      const semId = selectedSemester?.id || 1;
      if (subject && typeof subject === "object" && "code" in subject) {
        setSelectedSubject(subject);
      }
      navigateTo(
        targetSub?.code
          ? `${ROUTES.RESOURCES}?sem=${semId}&subject=${encodeURIComponent(targetSub.code)}`
          : ROUTES.RESOURCES
      );
    },
    [navigateTo, selectedSemester?.id, selectedSubject]
  );
  const goUnit = useCallback(
    (_resource, sub) => {
      const targetSub = sub || selectedSubject;
      const semId = selectedSemester?.id || 1;
      if (sub) setSelectedSubject(sub);
      navigateTo(
        targetSub?.code
          ? `${ROUTES.UNIT}?sem=${semId}&subject=${encodeURIComponent(targetSub.code)}`
          : ROUTES.UNIT
      );
    },
    [navigateTo, selectedSemester?.id, selectedSubject]
  );
  const goBackToDashboard = useCallback(() => goBackOr(ROUTES.DASHBOARD), [goBackOr]);
  const goBackToCourses = useCallback(() => goBackOr(ROUTES.COURSES), [goBackOr]);
  const goBackToBranch = useCallback(() => goBackOr(ROUTES.BRANCH), [goBackOr]);
  const goBackToSemester = useCallback(() => goBackOr(ROUTES.SEMESTER), [goBackOr]);
  const goBackToSubject = useCallback(() => goBackOr(ROUTES.SUBJECT), [goBackOr]);
  const goBackToResources = useCallback(() => goBackOr(ROUTES.RESOURCES), [goBackOr]);

  if (loading) {
    return <BrandSplashFallback isDarkMode={isDarkMode} />;
  }

  return (
    <Suspense fallback={<BrandSplashFallback isDarkMode={isDarkMode} />}>
      <Routes>
        <Route
          path={ROUTES.HOME}
          element={
            <Home
              onNavigateToDashboard={goDashboard}
              onNavigateToAdmin={goAdmin}
            />
          }
        />

        <Route path="/dashboard" element={<Outlet />}>
          <Route
            index
            element={
              <Dashboard
                isDarkMode={isDarkMode}
                onToggleTheme={toggleTheme}
                theme={theme}
                onNavigateToHome={goHome}
                onNavigateToBookmark={goBookmark}
                onNavigateToSettings={goSettings}
                onNavigateToFeedback={goFeedback}
                onNavigateToCourses={goCourses}
              />
            }
          />

          <Route path="courses" element={<Outlet />}>
            <Route
              index
              element={
                <Courses
                  university={selectedUniversity}
                  isDarkMode={isDarkMode}
                  onToggleTheme={toggleTheme}
                  theme={theme}
                  onNavigateToDashboard={goBackToDashboard}
                  onNavigateToBookmark={goBookmark}
                  onNavigateToHome={goHome}
                  onNavigateToSettings={goSettings}
                  onNavigateToFeedback={goFeedback}
                  onNavigateToBranch={goBranch}
                />
              }
            />

            <Route path="branch" element={<Outlet />}>
              <Route
                index
                element={
                  <Branch
                    university={selectedUniversity}
                    course={selectedCourse || DEFAULT_COURSE}
                    isDarkMode={isDarkMode}
                    onToggleTheme={toggleTheme}
                    theme={theme}
                    onNavigateToDashboard={goDashboard}
                    onNavigateToBookmark={goBookmark}
                    onNavigateToCourses={goBackToCourses}
                    onNavigateToHome={goHome}
                    onNavigateToSettings={goSettings}
                    onNavigateToFeedback={goFeedback}
                    onNavigateToSemester={goSemester}
                  />
                }
              />

              <Route path="semester" element={<Outlet />}>
                <Route
                  index
                  element={
                    <Semester
                      university={selectedUniversity}
                      course={selectedCourse || DEFAULT_COURSE}
                      branch={selectedBranch || DEFAULT_BRANCH}
                      isDarkMode={isDarkMode}
                      onToggleTheme={toggleTheme}
                      theme={theme}
                      onNavigateToDashboard={goDashboard}
                      onNavigateToBookmark={goBookmark}
                      onNavigateToCourses={goCourses}
                      onNavigateToBranch={goBackToBranch}
                      onNavigateToHome={goHome}
                      onNavigateToSettings={goSettings}
                      onNavigateToFeedback={goFeedback}
                      onNavigateToSubject={goSubject}
                    />
                  }
                />

                <Route path="subject" element={<Outlet />}>
                  <Route
                    index
                    element={
                      <Subject
                        university={selectedUniversity}
                        course={selectedCourse || DEFAULT_COURSE}
                        branch={selectedBranch || DEFAULT_BRANCH}
                        semester={effectiveSemester}
                        isDarkMode={isDarkMode}
                        onToggleTheme={toggleTheme}
                        theme={theme}
                        onNavigateToDashboard={goDashboard}
                        onNavigateToBookmark={goBookmark}
                        onNavigateToCourses={goCourses}
                        onNavigateToBranch={goBranch}
                        onNavigateToSemester={goBackToSemester}
                        onNavigateToHome={goHome}
                        onNavigateToSettings={goSettings}
                        onNavigateToFeedback={goFeedback}
                        onNavigateToResources={goResources}
                        onNavigateToUnit={goResources}
                      />
                    }
                  />

                  <Route path="resources" element={<Outlet />}>
                      <Route
                        index
                        element={
                          <Resources
                            university={selectedUniversity}
                            course={selectedCourse || DEFAULT_COURSE}
                            branch={selectedBranch || DEFAULT_BRANCH}
                            semester={effectiveSemester}
                            subject={effectiveSubject}
                            isDarkMode={isDarkMode}
                          onToggleTheme={toggleTheme}
                          theme={theme}
                          onNavigateToDashboard={goDashboard}
                          onNavigateToBookmark={goBookmark}
                          onNavigateToCourses={goCourses}
                          onNavigateToBranch={goBranch}
                          onNavigateToSemester={goSemester}
                          onNavigateToSubject={goBackToSubject}
                          onNavigateToHome={goHome}
                          onNavigateToSettings={goSettings}
                          onNavigateToFeedback={goFeedback}
                          onNavigateToUnit={goUnit}
                        />
                      }
                    />

                    <Route
                      path="unit"
                      element={
                        <Unit
                          university={selectedUniversity}
                          course={selectedCourse || DEFAULT_COURSE}
                          branch={selectedBranch || DEFAULT_BRANCH}
                          semester={effectiveSemester}
                          subject={effectiveSubject}
                          isDarkMode={isDarkMode}
                          onToggleTheme={toggleTheme}
                          theme={theme}
                          onNavigateToDashboard={goDashboard}
                          onNavigateToBookmark={goBookmark}
                          onNavigateToCourses={goCourses}
                          onNavigateToBranch={goBranch}
                          onNavigateToSemester={goSemester}
                          onNavigateToSubject={goSubject}
                          onNavigateToResources={goBackToResources}
                          onNavigateToHome={goHome}
                          onNavigateToSettings={goSettings}
                          onNavigateToFeedback={goFeedback}
                        />
                      }
                    />
                  </Route>
                </Route>
              </Route>
            </Route>
          </Route>
        </Route>

        <Route
          path={ROUTES.BOOKMARK}
          element={
            <Bookmark
              isDarkMode={isDarkMode}
              onToggleTheme={toggleTheme}
              theme={theme}
              onNavigateToDashboard={goBackToDashboard}
              onNavigateToSettings={goSettings}
              onNavigateToFeedback={goFeedback}
              onNavigateToHome={goHome}
              onNavigateToResources={goResources}
              onNavigateToUnit={goUnit}
            />
          }
        />

        <Route
          path={ROUTES.SETTINGS}
          element={
            <Settings
              currentTheme={theme}
              isDarkMode={isDarkMode}
              onToggleTheme={toggleTheme}
              onSaveTheme={setTheme}
              onNavigateToDashboard={goBackToDashboard}
              onNavigateToBookmark={goBookmark}
              onNavigateToHome={goHome}
              onNavigateToFeedback={goFeedback}
            />
          }
        />

        <Route
          path={ROUTES.FEEDBACK}
          element={
            <Feedback
              isDarkMode={isDarkMode}
              onToggleTheme={toggleTheme}
              theme={theme}
              onNavigateToDashboard={goBackToDashboard}
              onNavigateToBookmark={goBookmark}
              onNavigateToSettings={goSettings}
              onNavigateToHome={goHome}
            />
          }
        />

        <Route
          path={ROUTES.ADMIN}
          element={
            <Admin
              isDarkMode={isDarkMode}
              onToggleTheme={toggleTheme}
              onNavigateToDashboard={goDashboard}
              onNavigateToBookmark={goBookmark}
              onNavigateToSettings={goSettings}
              onNavigateToFeedback={goFeedback}
              onNavigateToHome={goHome}
            />
          }
        />

        {/* Direct URL aliases for top-level access */}
        <Route path="/courses" element={<Navigate to={ROUTES.COURSES} replace />} />
        <Route path="/branch" element={<Navigate to={ROUTES.BRANCH} replace />} />
        <Route path="/semester" element={<Navigate to={ROUTES.SEMESTER} replace />} />
        <Route path="/subject" element={<Navigate to={ROUTES.SUBJECT} replace />} />
        <Route path="/resources" element={<Navigate to={ROUTES.RESOURCES} replace />} />
        <Route path="/unit" element={<Navigate to={ROUTES.UNIT} replace />} />

        {/* Fallback */}
        <Route
          path="*"
          element={
            <Navigate to={user ? ROUTES.DASHBOARD : ROUTES.HOME} replace />
          }
        />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <MainApp />
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
