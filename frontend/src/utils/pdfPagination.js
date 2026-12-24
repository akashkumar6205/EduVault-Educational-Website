export const PDF_PART_SIZE_OPTIONS = [10, 20];

/**
 * Normalizes chunk size to one of the supported equal-part options (10 or 20).
 */
export function normalizePartSize(pagesPerPart) {
  const numeric = Number(pagesPerPart);
  return PDF_PART_SIZE_OPTIONS.includes(numeric) ? numeric : 10;
}

/**
 * Computes equal-part page ranges for a PDF document.
 * For example, 100 pages at 10/part yields 10 parts (1-10 ... 91-100);
 * 100 pages at 20/part yields 5 parts (1-20 ... 81-100).
 */
export function computePdfParts(totalPages, pagesPerPart = 10) {
  const safeTotal = Math.max(0, Math.floor(Number(totalPages) || 0));
  const safeSize = normalizePartSize(pagesPerPart);
  if (safeTotal === 0) return [];

  const totalParts = Math.ceil(safeTotal / safeSize);
  const parts = [];

  for (let part = 1; part <= totalParts; part++) {
    const startPage = (part - 1) * safeSize + 1;
    const endPage = Math.min(safeTotal, part * safeSize);
    parts.push({
      part,
      startPage,
      endPage,
      pageCount: endPage - startPage + 1,
    });
  }

  return parts;
}

/**
 * Returns the 1-indexed page range and clamped part index for the active part.
 */
export function getActivePdfPart(totalPages, currentPart = 1, pagesPerPart = 10) {
  const safeTotal = Math.max(0, Math.floor(Number(totalPages) || 0));
  const safeSize = normalizePartSize(pagesPerPart);

  if (safeTotal === 0) {
    return {
      part: 1,
      totalParts: 0,
      startPage: 0,
      endPage: 0,
      pageNumbers: [],
    };
  }

  const totalParts = Math.ceil(safeTotal / safeSize);
  const clampedPart = Math.max(1, Math.min(totalParts, Math.floor(Number(currentPart) || 1)));
  const startPage = (clampedPart - 1) * safeSize + 1;
  const endPage = Math.min(safeTotal, clampedPart * safeSize);
  const pageNumbers = [];
  for (let p = startPage; p <= endPage; p++) {
    pageNumbers.push(p);
  }

  return {
    part: clampedPart,
    totalParts,
    startPage,
    endPage,
    pageNumbers,
  };
}

/**
 * Computes which part contains a given 1-indexed page when switching chunk sizes.
 */
export function getPartForPage(pageNumber, totalPages, pagesPerPart = 10) {
  const safeTotal = Math.max(1, Math.floor(Number(totalPages) || 1));
  const safeSize = normalizePartSize(pagesPerPart);
  const safePage = Math.max(1, Math.min(safeTotal, Math.floor(Number(pageNumber) || 1)));
  return Math.floor((safePage - 1) / safeSize) + 1;
}
