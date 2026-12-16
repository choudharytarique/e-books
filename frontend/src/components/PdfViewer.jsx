import { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Loader2,
  AlertCircle,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export default function PdfViewer({
  url,
  authToken = null,
  initialPage = 1,
  title = 'E-BOOKS Reader',
  isPreview = false,
  onPageChange = null,
  headerExtra = null,
}) {
  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const touchStartX = useRef(null);

  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(Math.max(1, Number(initialPage) || 1));
  const [pageInput, setPageInput] = useState(String(Math.max(1, Number(initialPage) || 1)));
  const [zoomMultiplier, setZoomMultiplier] = useState(1);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    let loadedDoc = null;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const loadingTask = pdfjsLib.getDocument({
          url,
          httpHeaders: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
          rangeChunkSize: 65536,
          withCredentials: false,
        });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          loadedDoc.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        const startPg = Math.min(loadedDoc.numPages, Math.max(1, Number(initialPage) || 1));
        setCurrentPage(startPg);
        setPageInput(String(startPg));
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load PDF document.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
      if (loadedDoc) loadedDoc.destroy();
    };
  }, [url, authToken]);

  // Render current page onto responsive HiDPI canvas
  const renderPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current || !stageRef.current) return;

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore cancel error
      }
    }

    setRendering(true);
    try {
      const page = await pdfDoc.getPage(currentPage);
      const baseViewport = page.getViewport({ scale: 1 });
      const availableWidth = Math.max(280, stageRef.current.clientWidth - 24);
      const fitScale = Math.min(2.2, availableWidth / baseViewport.width);
      const effectiveScale = fitScale * zoomMultiplier;

      const viewport = page.getViewport({ scale: effectiveScale });
      const outputScale = Math.min(2.5, window.devicePixelRatio || 1);

      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;
      const task = page.render({ canvasContext: ctx, viewport, transform });
      renderTaskRef.current = task;
      await task.promise;
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        console.error('PDF page render error:', err);
      }
    } finally {
      setRendering(false);
    }
  }, [pdfDoc, currentPage, zoomMultiplier]);

  useEffect(() => {
    renderPage();
  }, [renderPage]);

  // Re-fit on window resize (e.g. Android rotation)
  useEffect(() => {
    const onResize = () => renderPage();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [renderPage]);

  // Notify parent of page change for progress persistence
  useEffect(() => {
    if (pdfDoc && numPages > 0 && typeof onPageChange === 'function') {
      onPageChange(currentPage, numPages);
    }
  }, [currentPage, numPages, pdfDoc, onPageChange]);

  const goToPage = useCallback(
    (target) => {
      if (!numPages) return;
      const clamped = Math.min(numPages, Math.max(1, Number(target) || 1));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [numPages]
  );

  // Keyboard navigation on desktop
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') goToPage(currentPage + 1);
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') goToPage(currentPage - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentPage, goToPage]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const progressPct = numPages > 0 ? Math.round((currentPage / numPages) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className="flex flex-col h-full w-full bg-slate-950 text-slate-100 select-none overflow-hidden"
    >
      {/* Top Reader Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-obsidian-900/95 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          {headerExtra}
          <div className="min-w-0">
            <h2 className="font-display font-bold text-sm sm:text-base truncate max-w-[200px] sm:max-w-md">
              {title}
            </h2>
            <div className="text-[11px] text-slate-400">
              {isPreview ? 'Free Preview Mode' : `Reading Progress: ${progressPct}%`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setZoomMultiplier((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono w-12 text-center text-slate-300">
            {Math.round(zoomMultiplier * 100)}%
          </span>
          <button
            onClick={() => setZoomMultiplier((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoomMultiplier(1)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95"
            title="Fit width"
            aria-label="Reset zoom"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95"
            title="Toggle fullscreen"
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 text-cyan-400" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Thin Neon Reading Progress Bar */}
      <div className="h-1 w-full bg-white/5">
        <div
          className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* PDF Canvas Viewport */}
      <div
        ref={stageRef}
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || zoomMultiplier > 1.15) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const delta = endX - touchStartX.current;
          touchStartX.current = null;
          if (delta < -55) goToPage(currentPage + 1);
          else if (delta > 55) goToPage(currentPage - 1);
        }}
        className="flex-1 overflow-auto flex items-start justify-center p-3 sm:p-6 bg-slate-900/90"
      >
        {loading ? (
          <div className="my-auto flex flex-col items-center gap-3 text-slate-300">
            <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
            <p className="text-sm">Loading encrypted eBook pages...</p>
          </div>
        ) : error ? (
          <div className="my-auto max-w-md text-center p-6 rounded-2xl bg-rose-950/50 border border-rose-500/30">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-2" />
            <p className="text-sm text-rose-100">{error}</p>
          </div>
        ) : (
          <div className="relative shadow-2xl rounded-lg overflow-hidden bg-white">
            <canvas ref={canvasRef} className="block max-w-none" />
            {rendering && (
              <div className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-cyan-300">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Touch-Friendly Page Navigation */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-obsidian-900/95 border-t border-white/10 pb-safe">
        <button
          onClick={() => goToPage(currentPage - 1)}
          disabled={currentPage <= 1 || loading}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 disabled:opacity-40 active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Prev</span>
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            goToPage(pageInput);
          }}
          className="flex items-center gap-2 text-sm"
        >
          <input
            type="number"
            min={1}
            max={Math.max(1, numPages)}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            className="w-14 text-center py-1.5 rounded-lg bg-obsidian-950 border border-white/15 text-white font-semibold focus:outline-none focus:border-cyan-400"
          />
          <span className="text-slate-400">/ {numPages || 1}</span>
        </form>

        <button
          onClick={() => goToPage(currentPage + 1)}
          disabled={currentPage >= numPages || loading}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-40 active:scale-95"
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
