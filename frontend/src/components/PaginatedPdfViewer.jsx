import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMaterialStreamUrl } from "../services/api";
import {
  PDF_PART_SIZE_OPTIONS,
  computePdfParts,
  getActivePdfPart,
  getPartForPage,
} from "../utils/pdfPagination";

let pdfjsLibPromise = null;

async function loadPdfJs() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    ])
      .then(([pdfjsLib, workerModule]) => {
        if (pdfjsLib?.GlobalWorkerOptions && workerModule?.default) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
        }
        return pdfjsLib;
      })
      .catch((err) => {
        pdfjsLibPromise = null;
        throw err;
      });
  }
  return pdfjsLibPromise;
}

const PdfPageCanvas = memo(function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  totalPages,
  containerWidth,
  zoom,
  scrollRootRef,
  isDarkMode,
  isPriorityPage = false,
  onFirstRender,
}) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const [isVisible, setIsVisible] = useState(isPriorityPage);
  const [pageRendered, setPageRendered] = useState(false);
  const [pageError, setPageError] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(1.414); // A4 default ratio

  useEffect(() => {
    setIsVisible(isPriorityPage);
    setPageRendered(false);
    setPageError(false);
  }, [pdfDoc, pageNumber, isPriorityPage]);

  useEffect(() => {
    if (isVisible) return;
    const node = wrapperRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      {
        root: scrollRootRef.current || null,
        rootMargin: "350px 0px",
        threshold: 0.01,
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible, scrollRootRef]);

  useEffect(() => {
    if (!pdfDoc || !isVisible || !containerWidth) return;

    let cancelled = false;
    let renderTask = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        if (baseViewport.width > 0) {
          setAspectRatio(baseViewport.height / baseViewport.width);
        }

        const targetCssWidth = Math.max(240, Math.min(containerWidth - 24, 920)) * zoom;
        const cssScale = targetCssWidth / baseViewport.width;
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = page.getViewport({ scale: cssScale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;
        renderTask = page.render({
          canvasContext: context,
          transform,
          viewport,
        });

        await renderTask.promise;
        if (!cancelled) {
          setPageRendered(true);
          setPageError(false);
          if (onFirstRender) onFirstRender();
        }
      } catch (err) {
        if (err?.name === "RenderingCancelledException" || cancelled) return;
        console.warn(`[PaginatedPdfViewer] Failed rendering page ${pageNumber}:`, err);
        if (!cancelled) {
          setPageError(true);
          if (onFirstRender) onFirstRender();
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Ignore cancel errors
        }
      }
    };
  }, [pdfDoc, pageNumber, isVisible, containerWidth, zoom, onFirstRender]);

  const placeholderWidth = Math.max(240, Math.min((containerWidth || 360) - 24, 920)) * zoom;
  const placeholderHeight = Math.round(placeholderWidth * aspectRatio);

  return (
    <div ref={wrapperRef} className="flex flex-col items-center w-full">
      <div
        className={`relative rounded-xl overflow-hidden shadow-md border transition-colors ${
          isDarkMode
            ? "bg-slate-900 border-slate-800"
            : "bg-white border-slate-200/90"
        }`}
        style={{
          minHeight: pageRendered ? undefined : `${Math.min(placeholderHeight, 680)}px`,
          width: pageRendered ? undefined : `${Math.floor(placeholderWidth)}px`,
          maxWidth: "100%",
        }}
      >
        {!pageRendered && !pageError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-slate-400">
            <div className="w-5 h-5 border-2 border-[#0284c7] border-t-transparent rounded-full animate-spin" />
            <span className="text-[11px] font-semibold">
              Loading page {pageNumber}...
            </span>
          </div>
        )}

        {pageError && (
          <div className="p-6 text-center text-xs text-rose-500">
            Could not render page {pageNumber}.
          </div>
        )}

        <canvas
          ref={canvasRef}
          className={`block max-w-full h-auto ${pageRendered ? "opacity-100" : "opacity-0"} transition-opacity duration-200`}
        />
      </div>

      <span className="mt-1.5 text-[11px] font-semibold text-slate-400 tabular-nums">
        Page {pageNumber} of {totalPages}
      </span>
    </div>
  );
});

export default function PaginatedPdfViewer({
  url,
  materialId = null,
  title = "Study Notes PDF",
  isDarkMode = false,
  defaultPagesPerPart = 10,
  onLoadComplete,
}) {
  const scrollContainerRef = useRef(null);
  const firstRenderNotifiedRef = useRef(false);
  const onLoadCompleteRef = useRef(onLoadComplete);
  onLoadCompleteRef.current = onLoadComplete;

  const [pdfDoc, setPdfDoc] = useState(null);
  const [totalPages, setTotalPages] = useState(0);
  const [pagesPerPart, setPagesPerPart] = useState(defaultPagesPerPart === 20 ? 20 : 10);
  const [currentPart, setCurrentPart] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);
  const [useIframeFallback, setUseIframeFallback] = useState(false);

  const notifyLoadComplete = useCallback(() => {
    if (!firstRenderNotifiedRef.current) {
      firstRenderNotifiedRef.current = true;
      onLoadCompleteRef.current?.();
    }
  }, []);

  // Measure scroll viewport width so canvases fit mobile and desktop cleanly (rAF-throttled)
  useEffect(() => {
    const node = scrollContainerRef.current;
    if (!node) return;

    let rafId = null;
    const updateWidth = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const nextWidth = node.clientWidth || 360;
        setContainerWidth((prev) => (prev === nextWidth ? prev : nextWidth));
      });
    };
    setContainerWidth(node.clientWidth || 360);

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        window.removeEventListener("resize", updateWidth);
      };
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [useIframeFallback]);

  // Load PDF metadata using HTTP Range requests (disableAutoFetch: true)
  useEffect(() => {
    if (!url) return;

    let cancelled = false;
    let activeTask = null;

    firstRenderNotifiedRef.current = false;
    setPdfDoc(null);
    setTotalPages(0);
    setCurrentPart(1);
    setZoom(1);
    setUseIframeFallback(false);

    const streamUrl = getMaterialStreamUrl(materialId);
    const candidateUrls = [url];
    if (streamUrl && streamUrl !== url) {
      candidateUrls.push(streamUrl);
    }

    const loadFromCandidates = async () => {
      let pdfjsLib;
      try {
        pdfjsLib = await loadPdfJs();
      } catch (libErr) {
        console.warn("[PaginatedPdfViewer] Could not load pdfjs-dist, falling back to iframe:", libErr);
        if (!cancelled) setUseIframeFallback(true);
        return;
      }

      for (const candidateUrl of candidateUrls) {
        if (cancelled) return;
        try {
          activeTask = pdfjsLib.getDocument({
            url: candidateUrl,
            disableAutoFetch: true,
            disableStream: false,
            rangeChunkSize: 65536,
          });
          const doc = await activeTask.promise;
          if (cancelled) {
            if (typeof activeTask?.destroy === "function") {
              Promise.resolve(activeTask.destroy()).catch(() => {});
            }
            return;
          }
          setPdfDoc(doc);
          setTotalPages(doc.numPages || 0);
          if (!doc.numPages) {
            notifyLoadComplete();
          }
          return;
        } catch (err) {
          if (cancelled) return;
          console.warn(`[PaginatedPdfViewer] Candidate failed (${candidateUrl}):`, err?.message || err);
          if (activeTask) {
            try {
              await activeTask.destroy();
            } catch {
              // Ignore destroy errors
            }
            activeTask = null;
          }
        }
      }

      if (!cancelled) {
        setUseIframeFallback(true);
      }
    };

    loadFromCandidates();

    return () => {
      cancelled = true;
      if (activeTask && typeof activeTask.destroy === "function") {
        try {
          Promise.resolve(activeTask.destroy()).catch(() => {});
        } catch {
          // Ignore destroy errors
        }
      }
    };
  }, [url, materialId, notifyLoadComplete]);

  const parts = useMemo(
    () => computePdfParts(totalPages, pagesPerPart),
    [totalPages, pagesPerPart]
  );

  const activePart = useMemo(
    () => getActivePdfPart(totalPages, currentPart, pagesPerPart),
    [totalPages, currentPart, pagesPerPart]
  );

  const handlePartChange = (nextPart) => {
    const clamped = Math.max(1, Math.min(activePart.totalParts || 1, nextPart));
    setCurrentPart(clamped);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePartSizeChange = (nextSize) => {
    if (nextSize === pagesPerPart) return;
    const anchorPage = activePart.startPage || 1;
    const nextPart = getPartForPage(anchorPage, totalPages || 1, nextSize);
    setPagesPerPart(nextSize);
    setCurrentPart(nextPart);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (useIframeFallback) {
    return (
      <iframe
        key={`fallback-${url}`}
        src={`${url}#toolbar=1&navpanes=0`}
        title={title}
        className="w-full h-full border-0"
        onLoad={notifyLoadComplete}
        onError={notifyLoadComplete}
      />
    );
  }

  return (
    <div className="flex flex-col w-full h-full">
      {/* Top Chunk / Zoom Controls Bar */}
      {totalPages > 0 && (
        <div
          className={`shrink-0 px-3 sm:px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${
            isDarkMode
              ? "bg-slate-900/90 border-slate-800 text-slate-200"
              : "bg-white/95 border-slate-200/80 text-slate-700"
          }`}
        >
          {/* Active Range Summary */}
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold px-2 py-0.5 rounded-md bg-[#0284c7]/10 text-[#0284c7] dark:text-sky-300 tabular-nums">
              Part {activePart.part} of {activePart.totalParts}
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">
              Pages {activePart.startPage}–{activePart.endPage} of {totalPages}
            </span>
          </div>

          {/* Pages Per Part Switcher + Zoom */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className={`inline-flex items-center rounded-lg p-0.5 border text-[11px] font-semibold ${
                isDarkMode
                  ? "bg-slate-800 border-slate-700"
                  : "bg-slate-100 border-slate-200"
              }`}
              title="Pages loaded per part"
            >
              {/* {PDF_PART_SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handlePartSizeChange(opt)}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    pagesPerPart === opt
                      ? "bg-[#0284c7] text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {opt} / part
                </button>
              ))} */}
            </div>

            <div
              className={`inline-flex items-center rounded-lg border text-xs font-semibold ${
                isDarkMode
                  ? "bg-slate-800 border-slate-700"
                  : "bg-white border-slate-200"
              }`}
            >
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                disabled={zoom <= 0.75}
                className="px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 rounded-l-lg cursor-pointer"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-2 py-1 border-x border-slate-200 dark:border-slate-700 text-[11px] tabular-nums cursor-pointer"
                title="Reset Zoom"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                disabled={zoom >= 2}
                className="px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 rounded-r-lg cursor-pointer"
                title="Zoom In"
                aria-label="Zoom In"
              >
                +
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scrollable Active-Part Canvas Stack */}
      <div
        ref={scrollContainerRef}
        className={`flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 ${
          isDarkMode ? "bg-slate-950" : "bg-slate-100"
        }`}
      >
        {pdfDoc &&
          activePart.pageNumbers.map((pageNum, idx) => (
            <PdfPageCanvas
              key={`${pagesPerPart}-${activePart.part}-${pageNum}`}
              pdfDoc={pdfDoc}
              pageNumber={pageNum}
              totalPages={totalPages}
              containerWidth={containerWidth}
              zoom={zoom}
              scrollRootRef={scrollContainerRef}
              isDarkMode={isDarkMode}
              isPriorityPage={idx === 0}
              onFirstRender={idx === 0 ? notifyLoadComplete : undefined}
            />
          ))}
      </div>

      {/* Bottom Equal-Parts Pagination Bar */}
      {activePart.totalParts > 1 && (
        <div
          className={`shrink-0 px-3 sm:px-5 py-2.5 border-t flex items-center justify-between gap-2 ${
            isDarkMode
              ? "bg-slate-900 border-slate-800 text-slate-200"
              : "bg-white border-slate-200 text-slate-700"
          }`}
        >
          <button
            type="button"
            onClick={() => handlePartChange(activePart.part - 1)}
            disabled={activePart.part <= 1}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isDarkMode
                ? "border-slate-700 hover:bg-slate-800"
                : "border-slate-200 hover:bg-slate-100"
            }`}
          >
            <span>←</span>
            <span>Prev Part</span>
          </button>

          {/* Compact Part Dropdown + Desktop Pills */}
          <div className="flex items-center gap-1.5 min-w-0">
            <select
              value={activePart.part}
              onChange={(e) => handlePartChange(Number(e.target.value))}
              aria-label="Select page part"
              className={`sm:hidden px-2.5 py-1.5 rounded-xl text-xs font-bold border focus:outline-none focus:ring-2 focus:ring-[#0284c7]/30 ${
                isDarkMode
                  ? "bg-slate-800 border-slate-700 text-slate-100"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              {parts.map((p) => (
                <option key={p.part} value={p.part}>
                  Part {p.part} (Pages {p.startPage}–{p.endPage})
                </option>
              ))}
            </select>

            <div className="hidden sm:flex items-center gap-1 overflow-x-auto max-w-md py-0.5">
              {parts.map((p) => (
                <button
                  key={p.part}
                  type="button"
                  onClick={() => handlePartChange(p.part)}
                  title={`Pages ${p.startPage}–${p.endPage}`}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    p.part === activePart.part
                      ? "bg-[#0284c7] text-white shadow-sm"
                      : isDarkMode
                      ? "bg-slate-800 text-slate-400 hover:text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {p.startPage}–{p.endPage}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handlePartChange(activePart.part + 1)}
            disabled={activePart.part >= activePart.totalParts}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0284c7] hover:bg-[#0369a1] text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span>Next Part</span>
            <span>→</span>
          </button>
        </div>
      )}
    </div>
  );
}
