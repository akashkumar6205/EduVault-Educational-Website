import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMaterials } from "../services/api";
import {
  SUBJECT_RESOURCES_META,
  buildMaterialPath,
  searchCurriculum,
} from "../utils/globalSearch";

const RESOURCE_TYPE_LABELS = {
  "handwritten-notes": "Notes",
  pyq: "PYQ",
  syllabus: "Syllabus",
  "unit-wise-important": "Important",
};

const RESOURCE_TYPE_COLORS = {
  "handwritten-notes":
    "bg-sky-100 text-[#0284c7] dark:bg-sky-950/70 dark:text-sky-300",
  pyq: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300",
  syllabus:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  "unit-wise-important":
    "bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
};

export default function GlobalSearchBar({
  value = "",
  onChange,
  placeholder = "Search subjects (e.g. DSA, OS), resources, or units...",
  isDarkMode = false,
  enableGlobalSearch = true,
  variant = "desktop",
  className = "",
}) {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const requestSeqRef = useRef(0);

  const [isOpen, setIsOpen] = useState(false);
  const [materials, setMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  const trimmed = String(value || "").trim();
  const showDropdown = enableGlobalSearch && isOpen && trimmed.length >= 2;

  const curriculumResults = useMemo(
    () => (enableGlobalSearch ? searchCurriculum(trimmed) : { subjects: [], units: [], resourceIntent: null }),
    [enableGlobalSearch, trimmed]
  );

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isOpen]);

  // Debounced backend materials search (both text search + top matched subject's resources)
  useEffect(() => {
    if (!enableGlobalSearch || trimmed.length < 2) {
      setMaterials([]);
      setLoadingMaterials(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoadingMaterials(true);

    const timer = setTimeout(async () => {
      try {
        const topSubject = curriculumResults.subjects[0];
        const requests = [
          getMaterials({ search: trimmed, branch: "all", limit: 15 }),
        ];
        if (topSubject?.code) {
          requests.push(
            getMaterials({ subjectCode: topSubject.code, branch: "all", limit: 50 })
          );
        }

        const responses = await Promise.allSettled(requests);
        if (requestSeqRef.current !== seq) return;

        const seenIds = new Set();
        const merged = [];
        for (const res of responses) {
          if (res.status === "fulfilled" && Array.isArray(res.value?.data)) {
            for (const item of res.value.data) {
              const id = item?._id || `${item?.subjectCode}-${item?.title}`;
              if (!seenIds.has(id)) {
                seenIds.add(id);
                merged.push(item);
              }
            }
          }
        }
        setMaterials(merged);
      } catch {
        if (requestSeqRef.current === seq) {
          setMaterials([]);
        }
      } finally {
        if (requestSeqRef.current === seq) {
          setLoadingMaterials(false);
        }
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [enableGlobalSearch, trimmed, curriculumResults.subjects]);

  const navigateToTarget = (path) => {
    setIsOpen(false);
    inputRef.current?.blur();
    if (onChange) {
      onChange("");
    }
    navigate(path);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }

    if (e.key === "Enter" && enableGlobalSearch && trimmed.length >= 2) {
      const topSubject = curriculumResults.subjects[0];
      if (topSubject) {
        e.preventDefault();
        if (curriculumResults.resourceIntent) {
          const targetRes = SUBJECT_RESOURCES_META.find(
            (r) => r.id === curriculumResults.resourceIntent
          );
          if (targetRes) {
            navigateToTarget(targetRes.buildPath(topSubject.semesterId, topSubject.code));
            return;
          }
        }
        navigateToTarget(
          `/dashboard/courses/branch/semester/subject/resources?sem=${topSubject.semesterId}&subject=${encodeURIComponent(topSubject.code)}`
        );
        return;
      }

      if (materials.length > 0) {
        e.preventDefault();
        navigateToTarget(buildMaterialPath(materials[0]));
        return;
      }

      if (curriculumResults.units.length > 0) {
        e.preventDefault();
        navigateToTarget(curriculumResults.units[0].path);
      }
    }
  };

  const getCountsForSubject = (subjectCode) => {
    const counts = {
      "handwritten-notes": 0,
      pyq: 0,
      syllabus: 0,
      "unit-wise-important": 0,
    };
    const target = String(subjectCode || "").toUpperCase();
    for (const m of materials) {
      if (String(m.subjectCode || "").toUpperCase() === target && counts[m.resourceType] !== undefined) {
        counts[m.resourceType] += 1;
      }
    }
    return counts;
  };

  const hasAnyResults =
    curriculumResults.subjects.length > 0 ||
    materials.length > 0 ||
    curriculumResults.units.length > 0;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange?.(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          className={`w-full pl-10 pr-8 py-2 rounded-full transition-all focus:outline-none focus:ring-2 focus:ring-[#0284c7]/30 ${
            variant === "mobile" ? "text-xs" : "text-xs sm:text-sm"
          } ${
            isDarkMode
              ? "bg-slate-800/80 border border-slate-700 text-slate-200 placeholder-slate-400 focus:bg-slate-800"
              : "bg-white border border-slate-200 text-slate-700 placeholder-slate-400 shadow-sm focus:border-[#0284c7]/50"
          }`}
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange?.("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      {/* Global Search Results Dropdown */}
      {showDropdown && (
        <div
          className={`absolute left-0 right-0 mt-2 rounded-2xl border shadow-2xl z-50 max-h-[75vh] overflow-y-auto ${
            isDarkMode
              ? "bg-slate-900 border-slate-700/80 text-slate-100"
              : "bg-white border-slate-200 text-slate-800"
          }`}
        >
          {/* Header hint */}
          <div
            className={`px-4 py-2.5 border-b flex items-center justify-between text-[11px] ${
              isDarkMode
                ? "border-slate-800 text-slate-400 bg-slate-900/95"
                : "border-slate-100 text-slate-500 bg-slate-50/70"
            }`}
          >
            <span>
              Global Search results for{" "}
              <strong className={isDarkMode ? "text-slate-200" : "text-slate-800"}>
                "{trimmed}"
              </strong>
            </span>
            {loadingMaterials ? (
              <span className="text-[#0284c7] font-medium">Searching materials...</span>
            ) : curriculumResults.subjects[0] ? (
              <span className="hidden sm:inline text-slate-400">
                Press <kbd className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold">Enter</kbd> to open
              </span>
            ) : null}
          </div>

          {!hasAnyResults && !loadingMaterials && (
            <div className="p-6 text-center">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                No subjects, resources, or units matched "{trimmed}"
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Try subject names or codes like DSA, OS, DBMS, CS-303, TOC, or a topic name.
              </p>
            </div>
          )}

          <div className="p-3 space-y-4">
            {/* 1. Matching Subjects with Direct Resource Quick-Access */}
            {curriculumResults.subjects.length > 0 && (
              <div>
                <p className="px-2 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Subjects &amp; All Resources
                </p>
                <div className="space-y-2.5">
                  {curriculumResults.subjects.slice(0, 3).map((sub, idx) => {
                    const subjectResourcesUrl = `/dashboard/courses/branch/semester/subject/resources?sem=${sub.semesterId}&subject=${encodeURIComponent(sub.code)}`;
                    const counts = getCountsForSubject(sub.code);
                    const showInlineResources = idx === 0 || sub.score >= 85;

                    return (
                      <div
                        key={sub.code}
                        className={`rounded-xl border p-3 transition-colors ${
                          idx === 0
                            ? isDarkMode
                              ? "bg-sky-950/25 border-sky-800/50"
                              : "bg-sky-50/60 border-sky-200/80"
                            : isDarkMode
                            ? "bg-slate-800/40 border-slate-800"
                            : "bg-slate-50/70 border-slate-200/70"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => navigateToTarget(subjectResourcesUrl)}
                          className="w-full flex items-center justify-between gap-2 text-left group cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-black tracking-wider px-2 py-0.5 rounded-md bg-[#0284c7] text-white">
                                {sub.code}
                              </span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {sub.semesterName}
                              </span>
                            </div>
                            <h4
                              className={`text-sm font-bold mt-1 truncate group-hover:text-[#0284c7] transition-colors ${
                                isDarkMode ? "text-white" : "text-slate-900"
                              }`}
                            >
                              {sub.name}
                            </h4>
                          </div>
                          <span className="shrink-0 text-xs font-bold text-[#0284c7] group-hover:underline">
                            Open Resources →
                          </span>
                        </button>

                        {showInlineResources && (
                          <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {SUBJECT_RESOURCES_META.map((resMeta) => {
                              const isIntentMatch = curriculumResults.resourceIntent === resMeta.id;
                              const count = counts[resMeta.id] || 0;
                              return (
                                <button
                                  key={resMeta.id}
                                  type="button"
                                  onClick={() =>
                                    navigateToTarget(resMeta.buildPath(sub.semesterId, sub.code))
                                  }
                                  className={`px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                    isIntentMatch
                                      ? "bg-[#0284c7] border-[#0284c7] text-white shadow-sm"
                                      : isDarkMode
                                      ? "bg-slate-900/80 border-slate-700/80 hover:border-[#0284c7] text-slate-200"
                                      : "bg-white border-slate-200 hover:border-[#0284c7] text-slate-700"
                                  }`}
                                >
                                  <span className="text-[11px] font-bold leading-tight block">
                                    {resMeta.label}
                                  </span>
                                  <span
                                    className={`text-[10px] mt-0.5 block ${
                                      isIntentMatch
                                        ? "text-sky-100"
                                        : count > 0
                                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {count > 0
                                      ? `${count} uploaded`
                                      : resMeta.id === "handwritten-notes"
                                      ? "5 Units"
                                      : "View"}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. Uploaded PDFs / Materials from Backend */}
            {materials.length > 0 && (
              <div>
                <p className="px-2 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Available Study Materials ({materials.length})
                </p>
                <div className="space-y-1">
                  {materials.slice(0, 6).map((mat) => (
                    <button
                      key={mat._id}
                      type="button"
                      onClick={() => navigateToTarget(buildMaterialPath(mat))}
                      className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isDarkMode
                          ? "hover:bg-slate-800/80 text-slate-200"
                          : "hover:bg-slate-100/80 text-slate-800"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              RESOURCE_TYPE_COLORS[mat.resourceType] ||
                              "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {RESOURCE_TYPE_LABELS[mat.resourceType] || mat.resourceType}
                          </span>
                          <span className="text-[10px] font-bold text-[#0284c7]">
                            {mat.subjectCode}
                          </span>
                          {mat.unitNumber && (
                            <span className="text-[10px] text-slate-400">{mat.unitNumber}</span>
                          )}
                          {mat.year && (
                            <span className="text-[10px] text-slate-400">{mat.year}</span>
                          )}
                        </div>
                        <p className="text-xs font-semibold truncate mt-0.5">{mat.title}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#0284c7] shrink-0">
                        Open →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Syllabus Units & Topics */}
            {curriculumResults.units.length > 0 && (
              <div>
                <p className="px-2 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Units &amp; Syllabus Topics
                </p>
                <div className="space-y-1">
                  {curriculumResults.units.slice(0, 5).map((unit) => (
                    <button
                      key={`${unit.subjectCode}-${unit.id}`}
                      type="button"
                      onClick={() => navigateToTarget(unit.path)}
                      className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isDarkMode
                          ? "hover:bg-slate-800/80 text-slate-200"
                          : "hover:bg-slate-100/80 text-slate-800"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-[#0284c7]">
                            {unit.subjectCode}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            {unit.number} · {unit.semesterName}
                          </span>
                        </div>
                        <p className="text-xs font-semibold truncate">{unit.name}</p>
                        <p className="text-[11px] text-slate-400 truncate">{unit.topics}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#0284c7] shrink-0">
                        View Unit →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
