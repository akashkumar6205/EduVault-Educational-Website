import { useState, useEffect, useRef, useCallback } from "react";
import {
  Routes,
  Route,
  Navigate,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";
import Home from "./components/Home";
import Dashboard from "./components/Dashboard";
import Bookmark from "./components/Bookmark";
import Settings from "./components/Settings";
import Courses from "./pages/courses";
import Branch from "./pages/Branch";
import Semester from "./pages/Semester";
import Subject from "./pages/Subject";
import Resources from "./pages/Resources";
import Unit from "./pages/Unit";
import Feedback from "./pages/Feedback";
import Admin from "./pages/Admin";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { RGPV_SUBJECTS_BY_SEMESTER } from "./utils/curriculumData";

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

const LEGACY_VIEW_TO_ROUTE = {
  home: ROUTES.HOME,
  dashboard: ROUTES.DASHBOARD,
  courses: ROUTES.COURSES,
  branch: ROUTES.BRANCH,
  semester: ROUTES.SEMESTER,
  subject: ROUTES.SUBJECT,
  resources: ROUTES.RESOURCES,
  unit: ROUTES.UNIT,
  settings: ROUTES.SETTINGS,
  feedback: ROUTES.FEEDBACK,
  bookmark: ROUTES.BOOKMARK,
};

const VALID_APP_PATHS = new Set(
  Object.values(ROUTES).filter((path) => path !== ROUTES.HOME)
);

const getSavedRoute = () => {
  try {
    const savedPath = localStorage.getItem(STORAGE_KEYS.PATH);
    if (savedPath) {
      const basePath = savedPath.split("?")[0];
      if (VALID_APP_PATHS.has(basePath)) {
        return savedPath;
      }
    }
    const legacyView = localStorage.getItem(STORAGE_KEYS.VIEW);
    if (legacyView && LEGACY_VIEW_TO_ROUTE[legacyView] && legacyView !== "home") {
      return LEGACY_VIEW_TO_ROUTE[legacyView];
    }
  } catch {
    // Ignore storage read errors
  }
  return ROUTES.DASHBOARD;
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
    getStoredItem(STORAGE_KEYS.UNIVERSITY, {
      code: "RGPV",
      name: "Rajiv Gandhi Proudyogiki Vishwavidyalaya",
    })
  );
  const [selectedCourse, setSelectedCourse] = useState(() =>
    getStoredItem(STORAGE_KEYS.COURSE, {
      id: "btech",
      code: "B.Tech",
      name: "Bachelor of Technology",
      duration: "4 Years · 8 Semesters",
    })
  );
  const [selectedBranch, setSelectedBranch] = useState(() =>
    getStoredItem(STORAGE_KEYS.BRANCH, {
      id: "cse",
      code: "CSE",
      name: "Computer Science & Engineering",
    })
  );
  const [selectedSemester, setSelectedSemester] = useState(() =>
    getStoredItem(STORAGE_KEYS.SEMESTER, { id: 1, name: "Semester 1" })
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

  // Sync current route path to localStorage for signed-in session restoration
  useEffect(() => {
    if (user && VALID_APP_PATHS.has(location.pathname)) {
      try {
        localStorage.setItem(STORAGE_KEYS.PATH, `${location.pathname}${location.search}`);
      } catch {
        // Ignore storage write errors
      }
    }
  }, [location.pathname, location.search, user]);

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
        navigate(getSavedRoute(), { replace: true });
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

  if (loading) {
    return (
      <div
        className="min-h-screen w-full flex items-center justify-center px-4 select-none"
        style={{
          backgroundColor: "#ffffff",
          fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
        role="status"
        aria-live="polite"
        aria-label="Loading EduVault"
      >
        <div className="flex flex-col items-center gap-6">
          <div className="flex items-center gap-1 text-5xl sm:text-6xl md:text-7xl tracking-tight leading-none">
            <span className="font-black" style={{ color: "#0f172a" }}>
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
                border: "3px solid #e2e8f0",
                borderTopColor: "#0284c7",
              }}
            />
            <span className="text-sm font-semibold tracking-wide" style={{ color: "#64748b" }}>
              Loading...
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path={ROUTES.HOME}
        element={
          <Home
            onNavigateToDashboard={() => navigateTo(ROUTES.DASHBOARD)}
            onNavigateToAdmin={() => navigateTo(ROUTES.ADMIN)}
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
              onNavigateToHome={() =>
                navigateTo(ROUTES.HOME, { state: { allowHome: true } })
              }
              onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
              onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
              onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
              onNavigateToCourses={(uni) => {
                if (uni) setSelectedUniversity(uni);
                navigateTo(ROUTES.COURSES);
              }}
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
                onNavigateToDashboard={() => goBackOr(ROUTES.DASHBOARD)}
                onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
                onNavigateToHome={() =>
                  navigateTo(ROUTES.HOME, { state: { allowHome: true } })
                }
                onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
                onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
                onNavigateToBranch={(course) => {
                  if (course) setSelectedCourse(course);
                  navigateTo(ROUTES.BRANCH);
                }}
              />
            }
          />

          <Route path="branch" element={<Outlet />}>
            <Route
              index
              element={
                <Branch
                  university={selectedUniversity}
                  course={
                    selectedCourse || {
                      id: "btech",
                      code: "B.Tech",
                      name: "Bachelor of Technology",
                      duration: "4 Years · 8 Semesters",
                    }
                  }
                  isDarkMode={isDarkMode}
                  onToggleTheme={toggleTheme}
                  theme={theme}
                  onNavigateToDashboard={() => navigateTo(ROUTES.DASHBOARD)}
                  onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
                  onNavigateToCourses={() => goBackOr(ROUTES.COURSES)}
                  onNavigateToHome={() =>
                    navigateTo(ROUTES.HOME, { state: { allowHome: true } })
                  }
                  onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
                  onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
                  onNavigateToSemester={(branch) => {
                    if (branch) setSelectedBranch(branch);
                    navigateTo(ROUTES.SEMESTER);
                  }}
                />
              }
            />

            <Route path="semester" element={<Outlet />}>
              <Route
                index
                element={
                  <Semester
                    university={selectedUniversity}
                    course={
                      selectedCourse || {
                        id: "btech",
                        code: "B.Tech",
                        name: "Bachelor of Technology",
                        duration: "4 Years · 8 Semesters",
                      }
                    }
                    branch={
                      selectedBranch || {
                        id: "cse",
                        code: "CSE",
                        name: "Computer Science & Engineering",
                      }
                    }
                    isDarkMode={isDarkMode}
                    onToggleTheme={toggleTheme}
                    theme={theme}
                    onNavigateToDashboard={() => navigateTo(ROUTES.DASHBOARD)}
                    onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
                    onNavigateToCourses={() => navigateTo(ROUTES.COURSES)}
                    onNavigateToBranch={() => goBackOr(ROUTES.BRANCH)}
                    onNavigateToHome={() =>
                      navigateTo(ROUTES.HOME, { state: { allowHome: true } })
                    }
                    onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
                    onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
                    onNavigateToSubject={(sem) => {
                      const nextSem = sem || selectedSemester || { id: 1, name: "Semester 1" };
                      if (sem) setSelectedSemester(sem);
                      navigateTo(`${ROUTES.SUBJECT}?sem=${nextSem.id}`);
                    }}
                  />
                }
              />

              <Route path="subject" element={<Outlet />}>
                <Route
                  index
                  element={
                    <Subject
                      university={selectedUniversity}
                      course={
                        selectedCourse || {
                          id: "btech",
                          code: "B.Tech",
                          name: "Bachelor of Technology",
                          duration: "4 Years · 8 Semesters",
                        }
                      }
                      branch={
                        selectedBranch || {
                          id: "cse",
                          code: "CSE",
                          name: "Computer Science & Engineering",
                        }
                      }
                      semester={
                        selectedSemester || { id: 1, name: "Semester 1" }
                      }
                      isDarkMode={isDarkMode}
                      onToggleTheme={toggleTheme}
                      theme={theme}
                      onNavigateToDashboard={() => navigateTo(ROUTES.DASHBOARD)}
                      onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
                      onNavigateToCourses={() => navigateTo(ROUTES.COURSES)}
                      onNavigateToBranch={() => navigateTo(ROUTES.BRANCH)}
                      onNavigateToSemester={() => goBackOr(ROUTES.SEMESTER)}
                      onNavigateToHome={() =>
                        navigateTo(ROUTES.HOME, { state: { allowHome: true } })
                      }
                      onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
                      onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
                      onNavigateToResources={(subject) => {
                        const targetSub = subject || selectedSubject;
                        const semId = selectedSemester?.id || 1;
                        if (subject) setSelectedSubject(subject);
                        navigateTo(
                          targetSub?.code
                            ? `${ROUTES.RESOURCES}?sem=${semId}&subject=${encodeURIComponent(targetSub.code)}`
                            : ROUTES.RESOURCES
                        );
                      }}
                      onNavigateToUnit={(subject) => {
                        const targetSub = subject || selectedSubject;
                        const semId = selectedSemester?.id || 1;
                        if (subject) setSelectedSubject(subject);
                        navigateTo(
                          targetSub?.code
                            ? `${ROUTES.RESOURCES}?sem=${semId}&subject=${encodeURIComponent(targetSub.code)}`
                            : ROUTES.RESOURCES
                        );
                      }}
                    />
                  }
                />

                <Route path="resources" element={<Outlet />}>
                  <Route
                    index
                    element={
                      <Resources
                        university={selectedUniversity}
                        course={
                          selectedCourse || {
                            id: "btech",
                            code: "B.Tech",
                            name: "Bachelor of Technology",
                            duration: "4 Years · 8 Semesters",
                          }
                        }
                        branch={
                          selectedBranch || {
                            id: "cse",
                            code: "CSE",
                            name: "Computer Science & Engineering",
                          }
                        }
                        semester={
                          selectedSemester || { id: 1, name: "Semester 1" }
                        }
                        subject={
                          selectedSubject || {
                            id: "chem",
                            code: "BT-101",
                            name: "Engineering Chemistry",
                          }
                        }
                        isDarkMode={isDarkMode}
                        onToggleTheme={toggleTheme}
                        theme={theme}
                        onNavigateToDashboard={() => navigateTo(ROUTES.DASHBOARD)}
                        onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
                        onNavigateToCourses={() => navigateTo(ROUTES.COURSES)}
                        onNavigateToBranch={() => navigateTo(ROUTES.BRANCH)}
                        onNavigateToSemester={() => navigateTo(ROUTES.SEMESTER)}
                        onNavigateToSubject={() => goBackOr(ROUTES.SUBJECT)}
                        onNavigateToHome={() =>
                          navigateTo(ROUTES.HOME, { state: { allowHome: true } })
                        }
                        onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
                        onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
                        onNavigateToUnit={(resource, sub) => {
                          const targetSub = sub || selectedSubject;
                          const semId = selectedSemester?.id || 1;
                          if (sub) setSelectedSubject(sub);
                          navigateTo(
                            targetSub?.code
                              ? `${ROUTES.UNIT}?sem=${semId}&subject=${encodeURIComponent(targetSub.code)}`
                              : ROUTES.UNIT
                          );
                        }}
                      />
                    }
                  />

                  <Route
                    path="unit"
                    element={
                      <Unit
                        university={selectedUniversity}
                        course={
                          selectedCourse || {
                            id: "btech",
                            code: "B.Tech",
                            name: "Bachelor of Technology",
                            duration: "4 Years · 8 Semesters",
                          }
                        }
                        branch={
                          selectedBranch || {
                            id: "cse",
                            code: "CSE",
                            name: "Computer Science & Engineering",
                          }
                        }
                        semester={
                          selectedSemester || { id: 1, name: "Semester 1" }
                        }
                        subject={
                          selectedSubject || {
                            id: "chem",
                            code: "BT-101",
                            name: "Engineering Chemistry",
                          }
                        }
                        isDarkMode={isDarkMode}
                        onToggleTheme={toggleTheme}
                        theme={theme}
                        onNavigateToDashboard={() => navigateTo(ROUTES.DASHBOARD)}
                        onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
                        onNavigateToCourses={() => navigateTo(ROUTES.COURSES)}
                        onNavigateToBranch={() => navigateTo(ROUTES.BRANCH)}
                        onNavigateToSemester={() => navigateTo(ROUTES.SEMESTER)}
                        onNavigateToSubject={() => navigateTo(ROUTES.SUBJECT)}
                        onNavigateToResources={() => goBackOr(ROUTES.RESOURCES)}
                        onNavigateToHome={() =>
                          navigateTo(ROUTES.HOME, { state: { allowHome: true } })
                        }
                        onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
                        onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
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
            onNavigateToDashboard={() => goBackOr(ROUTES.DASHBOARD)}
            onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
            onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
            onNavigateToHome={() =>
              navigateTo(ROUTES.HOME, { state: { allowHome: true } })
            }
            onNavigateToResources={() => navigateTo(ROUTES.RESOURCES)}
            onNavigateToUnit={() => navigateTo(ROUTES.UNIT)}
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
            onSaveTheme={(newTheme) => setTheme(newTheme)}
            onNavigateToDashboard={() => goBackOr(ROUTES.DASHBOARD)}
            onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
            onNavigateToHome={() =>
              navigateTo(ROUTES.HOME, { state: { allowHome: true } })
            }
            onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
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
            onNavigateToDashboard={() => goBackOr(ROUTES.DASHBOARD)}
            onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
            onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
            onNavigateToHome={() =>
              navigateTo(ROUTES.HOME, { state: { allowHome: true } })
            }
          />
        }
      />

      <Route
        path={ROUTES.ADMIN}
        element={
          <Admin
            isDarkMode={isDarkMode}
            onToggleTheme={toggleTheme}
            onNavigateToDashboard={() => navigateTo(ROUTES.DASHBOARD)}
            onNavigateToBookmark={() => navigateTo(ROUTES.BOOKMARK)}
            onNavigateToSettings={() => navigateTo(ROUTES.SETTINGS)}
            onNavigateToFeedback={() => navigateTo(ROUTES.FEEDBACK)}
            onNavigateToHome={() =>
              navigateTo(ROUTES.HOME, { state: { allowHome: true } })
            }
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
