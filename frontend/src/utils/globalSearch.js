import { RGPV_SUBJECTS_BY_SEMESTER, rgpvUnitsMap } from "./curriculumData.js";

/**
 * Common abbreviations, acronyms, and alternate names for RGPV subjects
 * so queries like "DSA", "OS", "DBMS", "TOC", "ADA" resolve directly.
 */
export const SUBJECT_ALIASES = {
  "BT-101": ["chem", "chemistry", "ec", "engineering chemistry"],
  "BT-102": ["m1", "math 1", "maths 1", "mathematics 1", "calculus"],
  "BT-103": ["eng", "english", "communication"],
  "BT-104": ["beee", "bee", "electrical", "electronics", "basic electrical"],
  "BT-105": ["eg", "ed", "engineering drawing", "engineering graphics", "graphics"],
  "BT-201": ["phy", "physics", "ep", "engineering physics"],
  "BT-202": ["m2", "math 2", "maths 2", "mathematics 2", "ode", "pde"],
  "BT-203": ["bme", "mechanical", "basic mechanical"],
  "BT-204": ["bce", "civil", "basic civil", "mechanics"],
  "BT-205": ["bcomp", "basic computer", "computer engineering", "c++"],
  "ES-301": ["es", "eee", "energy", "environment", "environmental", "evs"],
  "CS-302": ["ds", "discrete", "discrete structure", "discrete math", "dm"],
  "CS-303": [
    "dsa",
    "dasa",
    "ds",
    "data structure",
    "data structures",
    "data structure and algorithm",
    "data structures and algorithms",
    "linked list",
    "stack",
    "queue",
    "tree",
    "trees",
    "bst",
    "graph",
  ],
  "CS-304": ["digi", "digital", "digital system", "digital systems", "dld", "digital logic"],
  "CS-305": ["oopm", "oop", "oops", "object oriented", "c++"],
  "BT-401": ["m3", "math 3", "maths 3", "mathematics 3", "numerical"],
  "CS-402": ["ada", "daa", "algorithm", "algorithms", "analysis and design"],
  "CS-403": ["se", "software", "software engineering", "sdlc"],
  "CS-404": ["coa", "ca", "computer architecture", "computer organization"],
  "CS-405": ["os", "operating system", "operating systems"],
  "CS-501": ["toc", "automata", "theory of computation", "flat"],
  "CS-502": ["dbms", "database", "database management", "sql"],
  "CS-503": ["da", "data analytics", "analytics"],
  "CS-504": ["iwt", "web", "web technology", "internet and web"],
  "CS-601": ["ml", "machine learning"],
  "CS-602": ["cn", "networks", "computer networks", "networking"],
  "CS-603": ["cd", "compiler", "compiler design"],
  "CS-604": ["cg", "cgv", "computer graphics", "graphics"],
  "CS-701": ["sa", "software architecture", "software architectures"],
  "CS-702": ["dl", "drl", "deep learning", "reinforcement learning"],
  "CS-703": ["cns", "cis", "crypto", "cryptography", "information security"],
  "CS-704": ["bda", "big data", "hadoop", "spark"],
  "CS-801": ["iot", "internet of things"],
  "CS-802": ["bc", "blockchain"],
  "CS-803": ["cc", "cloud", "cloud computing"],
  "CS-804": ["proj", "project", "major project", "seminar"],
};

export const SUBJECT_RESOURCES_META = [
  {
    id: "handwritten-notes",
    label: "Handwritten Notes",
    shortLabel: "Notes",
    keywords: ["note", "notes", "handwritten", "unit", "units", "chapter"],
    buildPath: (semId, code) =>
      `/dashboard/courses/branch/semester/subject/resources/unit?sem=${semId}&subject=${encodeURIComponent(code)}`,
  },
  {
    id: "pyq",
    label: "PYQ",
    shortLabel: "PYQ",
    keywords: ["pyq", "pyqs", "previous", "paper", "papers", "question", "exam"],
    buildPath: (semId, code) =>
      `/dashboard/courses/branch/semester/subject/resources?sem=${semId}&subject=${encodeURIComponent(code)}&resource=pyq`,
  },
  {
    id: "syllabus",
    label: "Syllabus",
    shortLabel: "Syllabus",
    keywords: ["syllabus", "curriculum", "outline"],
    buildPath: (semId, code) =>
      `/dashboard/courses/branch/semester/subject/resources?sem=${semId}&subject=${encodeURIComponent(code)}&resource=syllabus`,
  },
  {
    id: "unit-wise-important",
    label: "Unit Wise Important",
    shortLabel: "Important",
    keywords: ["important", "imp", "repeated", "topics", "high-yield"],
    buildPath: (semId, code) =>
      `/dashboard/courses/branch/semester/subject/resources?sem=${semId}&subject=${encodeURIComponent(code)}&resource=unit-wise-important`,
  },
];

const RESOURCE_KEYWORDS_SET = new Set(
  SUBJECT_RESOURCES_META.flatMap((r) => r.keywords)
);

const normalizeText = (val) =>
  String(val || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const compactText = (val) =>
  String(val || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const buildAcronym = (name) => {
  const stopWords = new Set(["and", "of", "for", "in", "the", "with"]);
  return String(name || "")
    .split(/[\s&-]+/)
    .filter((w) => w && !stopWords.has(w.toLowerCase()))
    .map((w) => w[0].toLowerCase())
    .join("");
};

const ALL_SUBJECT_RECORDS = Object.entries(RGPV_SUBJECTS_BY_SEMESTER).flatMap(
  ([semKey, list]) => {
    const semesterId = Number(semKey);
    return list.map((sub) => {
      const code = sub.code.toUpperCase();
      const aliases = SUBJECT_ALIASES[code] || [];
      const acronym = buildAcronym(sub.name);
      const units = rgpvUnitsMap[code] || [];
      return {
        id: code.toLowerCase(),
        code,
        compactCode: compactText(code),
        name: sub.name,
        normalizedName: normalizeText(sub.name),
        acronym,
        aliases,
        semesterId,
        semesterName: `Semester ${semesterId}`,
        units,
      };
    });
  }
);

function detectResourceIntent(tokens) {
  for (const res of SUBJECT_RESOURCES_META) {
    if (tokens.some((tok) => res.keywords.includes(tok))) {
      return res.id;
    }
  }
  return null;
}

function scoreSubject(record, rawNormalized, rawCompact, subjectTokens) {
  if (!rawNormalized) return 0;

  // Check exact / prefix / substring against full query or subject-only tokens
  const queryToTest = subjectTokens.length > 0 ? subjectTokens.join(" ") : rawNormalized;
  const compactQuery = compactText(queryToTest);
  if (!compactQuery) return 0;

  let score = 0;

  // 1. Exact code or alias match
  if (record.compactCode === compactQuery) {
    score = Math.max(score, 120);
  }
  if (record.aliases.some((a) => compactText(a) === compactQuery || a === queryToTest)) {
    score = Math.max(score, 110);
  }
  if (record.acronym === compactQuery) {
    score = Math.max(score, 105);
  }

  // 2. Prefix / startsWith match
  if (record.compactCode.startsWith(compactQuery) || record.normalizedName.startsWith(queryToTest)) {
    score = Math.max(score, 90);
  }
  if (record.aliases.some((a) => a.startsWith(queryToTest) || compactText(a).startsWith(compactQuery))) {
    score = Math.max(score, 85);
  }

  // 3. Substring match on code, name, or aliases
  if (record.compactCode.includes(compactQuery) || record.normalizedName.includes(queryToTest)) {
    score = Math.max(score, 75);
  }
  if (record.aliases.some((a) => a.includes(queryToTest))) {
    score = Math.max(score, 70);
  }

  // 4. Token-by-token match (all subject tokens appear in name, code, or aliases)
  if (subjectTokens.length > 1) {
    const searchable = `${record.normalizedName} ${record.code.toLowerCase()} ${record.compactCode} ${record.aliases.join(" ")} ${record.acronym}`;
    const matchedAll = subjectTokens.every((t) => searchable.includes(t));
    if (matchedAll) {
      score = Math.max(score, 68);
    }
  }

  // 5. Unit topic match (boosts parent subject if a unit topic matches)
  if (score === 0 && compactQuery.length >= 3) {
    const unitHit = record.units.some(
      (u) =>
        normalizeText(u.name).includes(queryToTest) ||
        normalizeText(u.topics).includes(queryToTest)
    );
    if (unitHit) {
      score = 45;
    }
  }

  return score;
}

/**
 * Checks whether a single subject object (like on Subject.jsx) matches a query,
 * including aliases and acronyms (e.g. "DSA" matches "CS-303: Data Structure").
 */
export function subjectMatchesQuery(subject, rawQuery) {
  const normalized = normalizeText(rawQuery);
  if (!normalized) return true;
  const compact = compactText(rawQuery);
  const code = String(subject?.code || "").toUpperCase();
  const name = String(subject?.name || "");
  const id = String(subject?.id || "").toLowerCase();
  const aliases = SUBJECT_ALIASES[code] || [];
  const acronym = buildAcronym(name);

  return (
    normalizeText(name).includes(normalized) ||
    compactText(code).includes(compact) ||
    id.includes(compact) ||
    acronym.includes(compact) ||
    aliases.some((a) => a.includes(normalized) || compactText(a).includes(compact))
  );
}

/**
 * Searches all RGPV subjects (with aliases) and all 180 syllabus units/topics.
 */
export function searchCurriculum(rawQuery) {
  const normalizedQuery = normalizeText(rawQuery);
  const compactQuery = compactText(rawQuery);

  if (!normalizedQuery || compactQuery.length < 2) {
    return {
      normalizedQuery,
      resourceIntent: null,
      subjects: [],
      units: [],
    };
  }

  const tokens = normalizedQuery.split(" ").filter(Boolean);
  const resourceIntent = detectResourceIntent(tokens);
  const subjectTokens = tokens.filter((t) => !RESOURCE_KEYWORDS_SET.has(t));

  // Score subjects
  const subjects = ALL_SUBJECT_RECORDS.map((record) => ({
    ...record,
    score: scoreSubject(record, normalizedQuery, compactQuery, subjectTokens),
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.semesterId - b.semesterId);

  // Score units across all subjects
  const unitQuery = subjectTokens.length > 0 ? subjectTokens.join(" ") : normalizedQuery;
  const units = [];

  if (unitQuery.length >= 2) {
    for (const record of ALL_SUBJECT_RECORDS) {
      const subjectBoost = scoreSubject(record, normalizedQuery, compactQuery, subjectTokens) > 0 ? 15 : 0;
      for (const unit of record.units) {
        const unitNameNorm = normalizeText(unit.name);
        const unitTopicsNorm = normalizeText(unit.topics);
        const unitNumNorm = normalizeText(unit.number);
        let uScore = 0;

        if (unitNameNorm.includes(unitQuery)) uScore = 80;
        else if (unitTopicsNorm.includes(unitQuery)) uScore = 65;
        else if (
          subjectTokens.length > 1 &&
          subjectTokens.every(
            (t) =>
              unitNameNorm.includes(t) ||
              unitTopicsNorm.includes(t) ||
              unitNumNorm.includes(t) ||
              record.normalizedName.includes(t) ||
              record.aliases.includes(t) ||
              record.compactCode.includes(t)
          )
        ) {
          uScore = 60 + subjectBoost;
        }

        if (uScore > 0) {
          units.push({
            ...unit,
            subjectCode: record.code,
            subjectName: record.name,
            semesterId: record.semesterId,
            semesterName: record.semesterName,
            score: uScore,
            path: `/dashboard/courses/branch/semester/subject/resources/unit?sem=${record.semesterId}&subject=${encodeURIComponent(record.code)}&unit=${encodeURIComponent(unit.id)}`,
          });
        }
      }
    }
  }

  units.sort((a, b) => b.score - a.score || a.semesterId - b.semesterId);

  return {
    normalizedQuery,
    resourceIntent,
    subjects: subjects.slice(0, 6),
    units: units.slice(0, 6),
  };
}

export function getSubjectRecordByCode(code) {
  const target = compactText(code);
  return ALL_SUBJECT_RECORDS.find((r) => r.compactCode === target) || null;
}

export function buildMaterialPath(material) {
  const code = String(material?.subjectCode || "").toUpperCase();
  const record = getSubjectRecordByCode(code);
  const semId = Number(material?.semester) || record?.semesterId || 1;
  const type = material?.resourceType || "handwritten-notes";

  if (type === "handwritten-notes") {
    const unitParam = material?.unitId ? `&unit=${encodeURIComponent(material.unitId)}` : "";
    const matParam = material?._id ? `&materialId=${encodeURIComponent(material._id)}` : "";
    return `/dashboard/courses/branch/semester/subject/resources/unit?sem=${semId}&subject=${encodeURIComponent(code)}${unitParam}${matParam}`;
  }

  const matParam = material?._id ? `&materialId=${encodeURIComponent(material._id)}` : "";
  return `/dashboard/courses/branch/semester/subject/resources?sem=${semId}&subject=${encodeURIComponent(code)}&resource=${encodeURIComponent(type)}${matParam}`;
}
