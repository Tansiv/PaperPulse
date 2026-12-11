"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import BrandImage from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  File,
  FileSpreadsheet,
  FileText,
  FileType,
  GitCompare,
  Image as ImageIcon,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
  BarChart3,
  Files,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Moon,
  Sun,
  Settings,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import {
  CrossVerifyResponse,
  DocumentDetail,
  DocumentSummary,
  StatsResponse,
  fetchDocumentDetail,
  fetchAIReview,
  listDocuments,
  fetchStats,
  deleteDocument,
  reprocessDocument,
  reprocessFailed,
  runCrossVerify,
  saveCorrections,
  searchDocuments,
  uploadFiles,
} from "@/lib/api";
import { usePaperPulseAuth } from "@/components/auth-gate";

function usePaperPulseTheme() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const saved = window.localStorage.getItem("paperpulse-theme");
    const isDark = saved !== "light";
    setDark(isDark);
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
  }, []);
  const toggle = () => setDark((current) => {
    const next = !current;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    window.localStorage.setItem("paperpulse-theme", next ? "dark" : "light");
    return next;
  });
  return { dark, toggle };
}

function ThemeToggle({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  return <button type="button" onClick={onToggle} aria-label={`Switch to ${dark ? "light" : "dark"} theme`} aria-pressed={dark} title={`Switch to ${dark ? "light" : "dark"} mode`} className="theme-toggle"><span className="theme-toggle-icon"><Sun /></span><span className="theme-toggle-icon"><Moon /></span><span className="theme-toggle-thumb" /></button>;
}

function useSidebarPreference() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(window.localStorage.getItem("paperpulse-sidebar-collapsed") === "true"), []);
  const toggle = () => setCollapsed((current) => {
    const next = !current;
    window.localStorage.setItem("paperpulse-sidebar-collapsed", String(next));
    return next;
  });
  return { collapsed, toggle };
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    completed: "bg-emerald-100 text-emerald-800 border-emerald-200",
    processing: "bg-blue-100 text-blue-800 border-blue-200 animate-pulse",
    queued: "bg-amber-100 text-amber-800 border-amber-200",
    failed: "bg-rose-100 text-rose-800 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize border ${
        styles[status] || "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {status}
    </span>
  );
}

function ValidationBadge({
  status,
  needsReview,
}: {
  status: string;
  needsReview: boolean;
}) {
  if (status === "valid" && !needsReview) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" /> Valid
      </span>
    );
  }
  if (status === "needs_review" || needsReview) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <AlertTriangle className="w-3 h-3" /> {status === "invalid" ? "Invalid" : "Review"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
      {status}
    </span>
  );
}

function FileIcon({ type }: { type: string }) {
  const t = type.toLowerCase();
  if (["xlsx", "xls", "csv"].includes(t)) {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />;
  }
  if (["jpg", "jpeg", "png", "tif", "tiff"].includes(t)) {
    return <ImageIcon className="w-4 h-4 text-indigo-600 shrink-0" />;
  }
  return <FileText className="w-4 h-4 text-blue-600 shrink-0" />;
}

function FileTypeFilterIcon({ type }: { type: string }) {
  const normalized = type.toLowerCase();
  const extension = normalized.replace(/^.*\//, "").replace(/^\./, "");
  let Icon = File;
  let tone = "document";

  if (extension === "pdf") {
    Icon = FileText;
    tone = "pdf";
  } else if (["doc", "docx"].includes(extension) || normalized.includes("wordprocessingml") || normalized.includes("msword")) {
    Icon = FileType;
    tone = "word";
  } else if (["txt", "md", "markdown"].includes(extension) || normalized === "text/plain" || normalized === "text/markdown") {
    Icon = FileText;
    tone = "text";
  } else if (["csv", "xls", "xlsx"].includes(extension) || normalized === "text/csv" || normalized.includes("spreadsheetml") || normalized.includes("ms-excel")) {
    Icon = FileSpreadsheet;
    tone = "spreadsheet";
  } else if (["ppt", "pptx"].includes(extension) || normalized.includes("presentationml") || normalized.includes("ms-powerpoint")) {
    Icon = Presentation;
    tone = "presentation";
  } else if (extension === "epub") {
    Icon = BookOpen;
    tone = "ebook";
  } else if (["jpg", "jpeg", "png", "tif", "tiff", "gif", "webp", "bmp", "image"].includes(extension) || extension.startsWith("image/")) {
    Icon = ImageIcon;
    tone = "image";
  }

  return <span className={`file-type-icon file-type-icon--${tone}`} aria-hidden="true"><Icon className="h-4 w-4" strokeWidth={2} /></span>;
}

function DashboardPage() {
  const theme = usePaperPulseTheme();
  const sidebar = useSidebarPreference();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = usePathname();
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [docs, setDocs] = useState<Array<{ score: number | null; document: DocumentSummary }>>([]);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<Set<string>>(new Set());
  const [deletingDocuments, setDeletingDocuments] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);
  const [activeTab, setActiveTab] = useState<"fields" | "validation" | "text" | "history">("fields");

  // Search & filters
  const [query, setQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"hybrid" | "keyword" | "semantic">("hybrid");
  const [statusFilter, setStatusFilter] = useState("");
  const [fileTypeFilter, setFileTypeFilter] = useState("");
  const [reviewOnly, setReviewOnly] = useState(false);

  // Upload state
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Manual correction form state
  const [editForm, setEditForm] = useState({
    invoice_number: "",
    invoice_date: "",
    supplier_name: "",
    customer_name: "",
    subtotal: "",
    tax: "",
    total: "",
    currency: "",
    reviewer_note: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Cross-verify modal
  const [crossVerifyData, setCrossVerifyData] = useState<CrossVerifyResponse | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [s, res] = await Promise.all([
        fetchStats(),
        searchDocuments({
          q: query.trim() || undefined,
          mode: searchMode,
          status: statusFilter || undefined,
          file_type: fileTypeFilter || undefined,
          needs_review: reviewOnly ? true : undefined,
        }),
      ]);
      setStats(s);
      setDocs(res.results);
      const visibleIds = new Set(res.results.map(({ document }) => document.id));
      setSelectedDocumentIds((current) => new Set([...current].filter((id) => visibleIds.has(id))));
    } catch (err) {
      setBanner({ type: "err", text: `Could not refresh workspace data: ${String(err)}` });
    }
  }, [query, searchMode, statusFilter, fileTypeFilter, reviewOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll automatically while jobs are queued or processing
  useEffect(() => {
    const hasActive = docs.some(
      (d) => d.document.status === "queued" || d.document.status === "processing"
    );
    if (!hasActive) return;
    const timer = setInterval(loadData, 4000);
    return () => clearInterval(timer);
  }, [docs, loadData]);

  const openDocument = async (id: string) => {
    try {
      const detail = await fetchDocumentDetail(id);
      setSelectedDoc(detail);
      setEditForm({
        invoice_number: detail.invoice_number ?? "",
        invoice_date: detail.invoice_date ?? "",
        supplier_name: detail.supplier_name ?? "",
        customer_name: detail.customer_name ?? "",
        subtotal: detail.subtotal !== null ? String(detail.subtotal) : "",
        tax: detail.tax !== null ? String(detail.tax) : "",
        total: detail.total !== null ? String(detail.total) : "",
        currency: detail.currency ?? "",
        reviewer_note: "",
      });
    } catch (err) {
      setBanner({ type: "err", text: `Could not load document: ${err}` });
    }
  };

  const handleUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    setUploading(true);
    setBanner(null);
    try {
      const res = await uploadFiles(files);
      setBanner({ type: "ok", text: res.message });
      await loadData();
    } catch (err) {
      setBanner({ type: "err", text: `Upload failed: ${err}` });
    } finally {
      setUploading(false);
    }
  };

  const toggleDocumentSelection = (id: string) => {
    setSelectedDocumentIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectVisibleDocuments = () => {
    const visibleIds = docs.map(({ document }) => document.id);
    setSelectedDocumentIds((current) => {
      const next = new Set(current);
      if (visibleIds.every((id) => next.has(id))) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedDocumentIds);
    if (!ids.length || deletingDocuments) return;
    const confirmed = window.confirm(`Permanently delete ${ids.length} selected file${ids.length === 1 ? "" : "s"}?`);
    if (!confirmed) return;

    setDeletingDocuments(true);
    try {
      const outcomes = await Promise.allSettled(ids.map((id) => deleteDocument(id)));
      const deletedIds = ids.filter((_, index) => outcomes[index].status === "fulfilled");
      const failedCount = ids.length - deletedIds.length;
      setSelectedDocumentIds((current) => {
        const next = new Set(current);
        deletedIds.forEach((id) => next.delete(id));
        return next;
      });
      if (selectedDoc && deletedIds.includes(selectedDoc.id)) setSelectedDoc(null);
      setBanner({
        type: failedCount ? "err" : "ok",
        text: failedCount
          ? `Deleted ${deletedIds.length} file(s); ${failedCount} could not be deleted. Try again or refresh.`
          : `Deleted ${deletedIds.length} file(s).`,
      });
      await loadData();
    } finally {
      setDeletingDocuments(false);
    }
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc) return;
    setSavingEdit(true);
    try {
      const payload: Record<string, unknown> = {
        invoice_number: editForm.invoice_number || null,
        invoice_date: editForm.invoice_date || null,
        supplier_name: editForm.supplier_name || null,
        customer_name: editForm.customer_name || null,
        subtotal: editForm.subtotal !== "" ? Number(editForm.subtotal) : null,
        tax: editForm.tax !== "" ? Number(editForm.tax) : null,
        total: editForm.total !== "" ? Number(editForm.total) : null,
        currency: editForm.currency || null,
        reviewer_note: editForm.reviewer_note || undefined,
      };
      const updated = await saveCorrections(selectedDoc.id, payload);
      setSelectedDoc(updated);
      setBanner({ type: "ok", text: "Manual corrections saved & re-validated." });
      await loadData();
    } catch (err) {
      setBanner({ type: "err", text: `Failed to save corrections: ${err}` });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReprocessOne = async (id: string) => {
    try {
      await reprocessDocument(id);
      setBanner({ type: "ok", text: "Document re-queued for processing." });
      await loadData();
    } catch (err) {
      setBanner({ type: "err", text: `Could not reprocess document: ${String(err)}` });
    }
  };

  const handleReprocessAllFailed = async () => {
    const res = await reprocessFailed();
    setBanner({
      type: "ok",
      text: `Re-queued ${res.requeued_count} failed document(s).`,
    });
    await loadData();
  };

  const handleCrossVerify = async () => {
    try {
      const data = await runCrossVerify();
      setCrossVerifyData(data);
    } catch (err) {
      setBanner({ type: "err", text: `Cross-verification failed: ${err}` });
    }
  };

  return (
    <div className={`workspace-shell bg-slate-50 text-slate-900${sidebar.collapsed ? " sidebar-collapsed" : ""}`}>
      <aside className="workspace-sidebar hidden lg:flex shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-5">
        <div className="sidebar-brand flex items-center gap-2 px-2 mb-8">
          <BrandImage src="/paperpulse-icon.png" alt="PaperPulse" width={44} height={44} className="h-10 w-10 shrink-0 object-contain drop-shadow-[0_2px_5px_rgba(15,23,42,0.22)]" />
          <div>
            <p className="sidebar-label text-sm font-bold tracking-tight text-slate-900">PaperPulse</p>
            <p className="sidebar-label text-[10px] font-medium uppercase tracking-widest text-slate-400">Workspace</p>
          </div>
          <button type="button" className="sidebar-collapse-toggle ml-auto hidden lg:grid" onClick={sidebar.toggle} aria-label={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={sidebar.collapsed} title={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"}>{sidebar.collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
        </div>
        <nav aria-label="Workspace navigation" className="sidebar-navigation space-y-1 text-sm">
          <Link href="/" aria-current="page" className="side-nav-link is-active">
            <LayoutDashboard className="h-4 w-4" /><span className="sidebar-label">Overview</span>
          </Link>
          <Link href="/batch-upload" className="side-nav-link">
            <Upload className="h-4 w-4" /><span className="sidebar-label">Batch Upload</span>
          </Link>
          <Link href="/document-inspector" className="side-nav-link">
            <FileText className="h-4 w-4" /> <span className="sidebar-label flex-1">Document Inspector</span>
            {!!stats?.needs_review && <span className="sidebar-review-badge" aria-label={`${stats.needs_review} documents need review`}>{stats.needs_review}</span>}
          </Link>
          <Link href="/cross-verification" className="side-nav-link">
            <GitCompare className="h-4 w-4" /><span className="sidebar-label">Cross-verification</span>
          </Link>
          <Link href="/semantic-search" className="side-nav-link">
            <Search className="h-4 w-4" /><span className="sidebar-label">Semantic Search</span>
          </Link>
        </nav>
        <div className="sidebar-account-wrap mt-auto border-t border-slate-100 pt-3"><AccountCard /><Attribution /></div>
      </aside>
      <div className="workspace-main-scroll min-w-0 flex-1">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2"><ThemeToggle dark={theme.dark} onToggle={theme.toggle} /><button type="button" aria-label="Toggle workspace navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"><Menu className="h-4 w-4" /></button><button type="button" className="sidebar-collapse-toggle hidden lg:grid" onClick={sidebar.toggle} aria-label={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={sidebar.collapsed} title={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"}>{sidebar.collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button><div className="hidden text-xs text-slate-400 sm:block">Workspace <span className="px-2">›</span><span className="font-semibold text-slate-700">Dashboard</span></div></div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCrossVerify}
              aria-label="Cross-verify documents"
              title="Cross-verify documents"
              className="header-action inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition"
            >
              <GitCompare className="w-4 h-4" />
              Cross-Verify
            </button>
            <button
              onClick={handleReprocessAllFailed}
              aria-label="Retry failed documents"
              title="Retry failed documents"
              className="header-action inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition"
            >
              <RefreshCw className="w-4 h-4" />
              Retry
            </button>
          </div>
        </div>
      </header>
      <MobileNavDrawer open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} active={pathname} reviewCount={stats?.needs_review ?? 0} />

      <main className="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-6">
        {banner && (
          <div
            className={`flex items-center justify-between px-4 py-2.5 rounded-lg text-sm border ${
              banner.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
          >
            <div className="min-w-0 flex-1">
              <span>{banner.text}</span>
            </div>
            <button onClick={() => setBanner(null)} aria-label="Dismiss message" className="p-1 hover:opacity-70">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="dashboard-kpi-grid grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div className="dashboard-kpi-card bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Total Documents</p>
            <p className="text-2xl font-bold mt-1">{stats?.total ?? 0}</p>
          </div>
          <div className="dashboard-kpi-card bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Completed</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {stats?.completed ?? 0}
            </p>
          </div>
          <div className="dashboard-kpi-card bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Needs Review</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">
              {stats?.needs_review ?? 0}
            </p>
          </div>
          <div className="dashboard-kpi-card bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Failed</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">
              {stats?.failed ?? 0}
            </p>
          </div>
          <div className="dashboard-kpi-card bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Avg Latency</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">
              {stats?.avg_processing_time_ms !== null && stats?.avg_processing_time_ms !== undefined
                ? `${Math.round(stats.avg_processing_time_ms)} ms`
                : "—"}
            </p>
          </div>
          <div className="dashboard-kpi-card bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Success Rate</p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">{stats?.success_rate_pct ?? 0}%</p>
          </div>
        </div>

        <section className="dashboard-summary-grid grid gap-4 md:grid-cols-2" aria-label="Upload summary">
          <article className="dashboard-summary-card rounded-xl border border-slate-200 bg-white p-4 sm:p-[1.125rem]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div><p className="dashboard-section-eyebrow">Library overview</p><h2 className="dashboard-summary-title mt-1">Uploads by file type</h2></div>
              <span className="dashboard-summary-icon"><Files className="h-4 w-4" aria-hidden="true" /></span>
            </div>
            <div className="flex min-h-9 flex-wrap gap-2">
              {Object.entries(stats?.file_types ?? {}).length ? Object.entries(stats?.file_types ?? {}).map(([type, count]) => (
                <button key={type} type="button" aria-label={`Filter by ${type.toUpperCase()}, ${count} ${count === 1 ? "file" : "files"}`} aria-pressed={fileTypeFilter === type} onClick={() => setFileTypeFilter(current => current === type ? "" : type)} className={`file-type-chip${fileTypeFilter === type ? " is-selected" : ""}`} title={`Filter by ${type.toUpperCase()} (${count})`}>
                  <FileTypeFilterIcon type={type} /><span className="file-type-count" aria-hidden="true">{count}</span>
                </button>
              )) : <span className="text-sm text-slate-500">No uploads yet</span>}
            </div>
            <p className="mt-3 text-xs text-slate-500">{fileTypeFilter ? <>Showing <strong>{fileTypeFilter.toUpperCase()}</strong> documents. <button className="font-semibold text-sky-700 hover:underline" onClick={() => setFileTypeFilter("")}>Clear filter</button></> : "Select a format to filter the document list."}</p>
          </article>
          <article className="dashboard-summary-card rounded-xl border border-slate-200 bg-white p-4 sm:p-[1.125rem]">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div><p className="dashboard-section-eyebrow">Latest activity</p><h2 className="dashboard-summary-title mt-1">Recent uploads</h2></div>
              <span className="dashboard-summary-icon"><Clock className="h-4 w-4" aria-hidden="true" /></span>
            </div>
            <ul className="dashboard-recent-list">
              {(stats?.recent_uploads ?? []).map((file) => <li key={file.id}><Link href={`/document-inspector?id=${encodeURIComponent(file.id)}`} className="dashboard-recent-link" title={`Review ${file.filename}`}><span className="dashboard-recent-file"><FileIcon type={file.file_type} /><span className="min-w-0"><span className="block truncate text-sm font-medium">{file.filename}</span><span className="mt-0.5 block text-xs text-slate-500">{file.file_type.toUpperCase()}</span></span></span><span className={`recent-status status-${file.status}`}>{file.status}</span></Link></li>)}
              {!stats?.recent_uploads?.length && <li className="py-3 text-sm text-slate-500">No recent uploads</li>}
            </ul>
          </article>
        </section>

        {/* Drag & Drop Upload */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files) handleUpload(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInputRef.current?.click(); } }}
          className={`dashboard-upload-zone cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
            isDragging
              ? "border-indigo-500 bg-indigo-50/70"
              : "border-slate-300 bg-white hover:border-indigo-400"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,.xlsx,.xls,.csv,.docx,.txt"
            className="hidden"
            onChange={(e) => e.target.files && handleUpload(e.target.files)}
          />
          <Upload className="w-8 h-8 mx-auto text-indigo-600 mb-2" />
          <p className="text-sm font-medium text-slate-800">
            {uploading
              ? "Uploading & queuing background jobs..."
              : "Drop multiple invoices, receipts, or spreadsheets here — or click to browse"}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Supports PDF (digital & scanned), JPG, PNG, TIFF, XLSX, XLS, CSV, DOCX, and TXT
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="dashboard-filter-panel bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative w-full min-w-0 flex-1 sm:min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by invoice #, supplier, line items, or semantic meaning..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-medium">
            {(["hybrid", "keyword", "semantic"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setSearchMode(m)}
                className={`px-2.5 py-1 rounded-md capitalize transition flex items-center gap-1 ${
                  searchMode === m
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m === "semantic" && <Sparkles className="w-3 h-3" />}
                {m}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter documents by processing status"
            className="text-sm"
          >
            <option value="">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="processing">Processing</option>
            <option value="queued">Queued</option>
            <option value="failed">Failed</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={reviewOnly}
              onChange={(e) => setReviewOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Needs Review Only
          </label>
        </div>

        {/* Main Split View: Document Table + Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div id="document-list" className={`dashboard-document-panel ${selectedDoc ? "lg:col-span-7" : "lg:col-span-12"} bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <p className="text-sm text-slate-600">
                {selectedDocumentIds.size ? <><span className="font-semibold text-slate-900">{selectedDocumentIds.size}</span> file(s) selected</> : "Select files to manage them"}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectVisibleDocuments}
                  disabled={!docs.length || deletingDocuments}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {docs.length && docs.every(({ document }) => selectedDocumentIds.has(document.id)) ? "Deselect visible" : "Select visible"}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  disabled={!selectedDocumentIds.size || deletingDocuments}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deletingDocuments ? "Deleting..." : `Delete selected${selectedDocumentIds.size ? ` (${selectedDocumentIds.size})` : ""}`}
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="w-10 px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all visible files"
                        checked={docs.length > 0 && docs.every(({ document }) => selectedDocumentIds.has(document.id))}
                        onChange={selectVisibleDocuments}
                        disabled={!docs.length || deletingDocuments}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </th>
                    <th className="px-4 py-3">Document</th>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Validation</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        No documents found. Upload files above to begin processing.
                      </td>
                    </tr>
                  ) : (
                    docs.map(({ document: d, score }) => (
                      <tr
                        key={d.id}
                        onClick={() => openDocument(d.id)}
                        className={`dashboard-document-row cursor-pointer transition ${selectedDocumentIds.has(d.id) ? "bg-rose-50/40" : "hover:bg-slate-50"} ${
                          selectedDoc?.id === d.id ? "bg-indigo-50/50" : ""
                        }`}
                      >
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${d.filename}`}
                            checked={selectedDocumentIds.has(d.id)}
                            onChange={() => toggleDocumentSelection(d.id)}
                            disabled={deletingDocuments}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <FileIcon type={d.file_type} />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate max-w-[190px]">
                                {d.filename}
                              </p>
                              <p className="text-xs text-slate-400">
                                {d.file_type.toUpperCase()} · {d.page_count}p
                                {score !== null ? ` · score ${score.toFixed(2)}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {d.invoice_number || "—"}
                        </td>
                        <td className="px-4 py-3 truncate max-w-[150px]">
                          {d.supplier_name || "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {d.total !== null
                            ? `${d.currency ? d.currency + " " : ""}${d.total.toFixed(2)}`
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={d.status} />
                        </td>
                        <td className="px-4 py-3">
                          <ValidationBadge
                            status={d.validation_status}
                            needsReview={d.needs_review}
                          />
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => handleReprocessOne(d.id)}
                            title="Reprocess document"
                            className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Document Inspector */}
          {selectedDoc && (
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="min-w-0">
                  <h2 className="font-semibold text-sm truncate">
                    {selectedDoc.filename}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Method: {selectedDoc.structured_data?.extraction_method || "—"} ·{" "}
                    {selectedDoc.processing_time_ms ?? "—"} ms
                  </p>
                </div>
                <button
                  onClick={() => setSelectedDoc(null)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-slate-200 text-xs font-medium">
                {(
                  [
                    ["fields", "Extracted & Edit"],
                    ["validation", `Validation (${selectedDoc.validation_errors.length})`],
                    ["text", "Raw Text"],
                    ["history", "History"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={`flex-1 py-2.5 text-center border-b-2 transition ${
                      activeTab === key
                        ? "border-indigo-600 text-indigo-700 bg-indigo-50/30"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="p-4 max-h-[650px] overflow-y-auto space-y-4">
                {selectedDoc.error_message && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{selectedDoc.error_message}</span>
                  </div>
                )}

                {activeTab === "fields" && (
                  <form onSubmit={handleSaveCorrection} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <label className="block">
                        <span className="text-slate-500">Invoice Number</span>
                        <input
                          type="text"
                          value={editForm.invoice_number}
                          onChange={(e) =>
                            setEditForm({ ...editForm, invoice_number: e.target.value })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Invoice Date</span>
                        <input
                          type="text"
                          value={editForm.invoice_date}
                          onChange={(e) =>
                            setEditForm({ ...editForm, invoice_date: e.target.value })
                          }
                          placeholder="YYYY-MM-DD"
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block col-span-2">
                        <span className="text-slate-500">Supplier Name</span>
                        <input
                          type="text"
                          value={editForm.supplier_name}
                          onChange={(e) =>
                            setEditForm({ ...editForm, supplier_name: e.target.value })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block col-span-2">
                        <span className="text-slate-500">Customer Name</span>
                        <input
                          type="text"
                          value={editForm.customer_name}
                          onChange={(e) =>
                            setEditForm({ ...editForm, customer_name: e.target.value })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Subtotal</span>
                        <input
                          type="number"
                          step="0.01"
                          value={editForm.subtotal}
                          onChange={(e) =>
                            setEditForm({ ...editForm, subtotal: e.target.value })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Tax</span>
                        <input
                          type="number"
                          step="0.01"
                          value={editForm.tax}
                          onChange={(e) =>
                            setEditForm({ ...editForm, tax: e.target.value })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Total</span>
                        <input
                          type="number"
                          step="0.01"
                          value={editForm.total}
                          onChange={(e) =>
                            setEditForm({ ...editForm, total: e.target.value })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Currency</span>
                        <input
                          type="text"
                          value={editForm.currency}
                          onChange={(e) =>
                            setEditForm({ ...editForm, currency: e.target.value })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                      <label className="block col-span-2">
                        <span className="text-slate-500">Reviewer Note (optional)</span>
                        <input
                          type="text"
                          value={editForm.reviewer_note}
                          onChange={(e) =>
                            setEditForm({ ...editForm, reviewer_note: e.target.value })
                          }
                          placeholder="Reason for manual correction..."
                          className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition disabled:opacity-60"
                    >
                      {savingEdit ? "Saving..." : "Save Corrections & Re-Validate"}
                    </button>

                    {/* Line items */}
                    {selectedDoc.structured_data?.line_items &&
                      selectedDoc.structured_data.line_items.length > 0 && (
                        <div className="pt-2">
                          <h3 className="text-xs font-semibold text-slate-700 mb-2">
                            Line Items ({selectedDoc.structured_data.line_items.length})
                          </h3>
                          <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
                            <thead className="bg-slate-50 text-slate-500">
                              <tr>
                                <th className="p-2 text-left">Description</th>
                                <th className="p-2 text-right">Qty</th>
                                <th className="p-2 text-right">Unit</th>
                                <th className="p-2 text-right">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {selectedDoc.structured_data.line_items.map((item, idx) => (
                                <tr key={idx}>
                                  <td className="p-2">{item.description || "—"}</td>
                                  <td className="p-2 text-right">{item.quantity ?? "—"}</td>
                                  <td className="p-2 text-right">{item.unit_price ?? "—"}</td>
                                  <td className="p-2 text-right font-medium">
                                    {item.amount ?? "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                  </form>
                )}

                {activeTab === "validation" && (
                  <div className="space-y-2">
                    {selectedDoc.validation_errors.length === 0 ? (
                      <div className="p-4 rounded-lg bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        All validation checks passed!
                      </div>
                    ) : (
                      selectedDoc.validation_errors.map((err, i) => (
                        <div
                          key={i}
                          className={`p-3 rounded-lg border text-xs ${
                            err.severity === "error"
                              ? "bg-rose-50 border-rose-200 text-rose-800"
                              : "bg-amber-50 border-amber-200 text-amber-800"
                          }`}
                        >
                          <div className="font-semibold flex items-center justify-between">
                            <span>{err.code}</span>
                            <span className="uppercase text-[10px]">{err.severity}</span>
                          </div>
                          <p className="mt-1">{err.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === "text" && (
                  <pre className="text-xs bg-slate-900 text-slate-100 p-3 rounded-lg whitespace-pre-wrap font-mono">
                    {selectedDoc.extracted_text || "No extracted text available."}
                  </pre>
                )}

                {activeTab === "history" && (
                  <div className="space-y-2">
                    {selectedDoc.processing_history.map((h) => (
                      <div
                        key={h.id}
                        className="p-2.5 rounded-lg border border-slate-200 text-xs flex items-start gap-2"
                      >
                        <Clock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-medium">
                            {h.stage} · <span className="text-slate-500">{h.status}</span>
                          </p>
                          <p className="text-slate-600">{h.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Cross-Verification Modal */}
      {crossVerifyData && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full max-h-[80vh] flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-base">
                  Cross-Verification Report (PDF-PDF & PDF-Excel)
                </h2>
                <p className="text-xs text-slate-500">
                  Checked {crossVerifyData.total_invoices_checked} unique invoice(s) ·{" "}
                  {crossVerifyData.matched_pairs} pair(s) ·{" "}
                  {crossVerifyData.discrepancy_count} discrepancy(ies)
                </p>
              </div>
              <button
                onClick={() => setCrossVerifyData(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2.5">
              {crossVerifyData.discrepancies.length === 0 ? (
                <div className="p-6 text-center text-sm text-emerald-700 bg-emerald-50 rounded-lg border border-emerald-200">
                  No discrepancies found across matched PDF and Excel/CSV documents!
                </div>
              ) : (
                crossVerifyData.discrepancies.map((d, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg border text-xs ${
                      d.severity === "error"
                        ? "bg-rose-50 border-rose-200 text-rose-900"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>
                        Invoice {d.invoice_number} · {d.comparison_type.toUpperCase()}
                      </span>
                      <span>Field: {d.field}</span>
                    </div>
                    <p className="mt-1">{d.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

function WorkspaceShell({ children, active }: { children: React.ReactNode; active: string }) {
  const theme = usePaperPulseTheme();
  const sidebar = useSidebarPreference();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const links = [
    ["/", "Dashboard", LayoutDashboard],
    ["/batch-upload", "Batch Upload", Upload],
    ["/document-inspector", "Document Inspector", FileText],
    ["/cross-verification", "Cross-verification", GitCompare],
    ["/semantic-search", "Semantic Search", Search],
  ] as const;
  return (
    <div className={`workspace-shell bg-slate-50 text-slate-900${sidebar.collapsed ? " sidebar-collapsed" : ""}`}>
      <aside className="workspace-sidebar hidden lg:flex shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-5">
        <Link href="/" className="sidebar-brand mb-8 flex items-center gap-2 px-2">
          <BrandImage src="/paperpulse-icon.png" alt="PaperPulse" width={44} height={44} className="h-10 w-10 shrink-0 object-contain drop-shadow-[0_2px_5px_rgba(15,23,42,0.22)]" />
          <span className="sidebar-label"><b className="block text-sm">PaperPulse</b><small className="text-[10px] uppercase tracking-widest text-slate-400">Workspace</small></span>
          <button type="button" className="sidebar-collapse-toggle ml-auto hidden lg:grid" onClick={sidebar.toggle} aria-label={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={sidebar.collapsed} title={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"}>{sidebar.collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
        </Link>
        <p className="sidebar-label px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">Workspace</p>
        <nav className="sidebar-navigation space-y-1 text-sm">
          {links.map(([href, label, Icon]) => <Link key={href} href={href} aria-current={active === href ? "page" : undefined} title={sidebar.collapsed ? label : undefined} className={`side-nav-link${active === href ? " is-active" : ""}`}><Icon className="h-4 w-4" /><span className="sidebar-label">{label}</span></Link>)}
        </nav>
        <div className="sidebar-account-wrap mt-auto border-t border-slate-100 pt-3"><AccountCard /><Attribution /></div>
      </aside>
      <main className="workspace-main-scroll min-w-0 flex-1">
        <header className="workspace-topbar border-b border-slate-200 bg-white"><div className="flex h-[60px] items-center justify-between px-4 sm:px-8"><div className="flex items-center gap-2"><ThemeToggle dark={theme.dark} onToggle={theme.toggle} /><button type="button" aria-label="Toggle workspace navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"><Menu className="h-4 w-4" /></button><button type="button" className="sidebar-collapse-toggle hidden lg:grid" onClick={sidebar.toggle} aria-label={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={sidebar.collapsed} title={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"}>{sidebar.collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button><div className="hidden text-xs text-slate-400 sm:block">Workspace <span className="px-2">›</span><b className="text-slate-700">{links.find(([href]) => href === active)?.[1]}</b></div></div><div className="text-xs text-slate-400"><span className="hidden sm:inline">PaperPulse workspace</span><span className="sm:hidden">Workspace</span></div></div></header>
        <MobileNavDrawer open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} active={active} />
        <div className="mx-auto max-w-[1320px] p-3 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}

function MobileNavDrawer({ open, onClose, active, reviewCount = 0 }: { open: boolean; onClose: () => void; active: string; reviewCount?: number }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  const links = [["/", "Dashboard", LayoutDashboard], ["/batch-upload", "Batch Upload", Upload], ["/document-inspector", "Document Inspector", FileText], ["/cross-verification", "Cross-verification", GitCompare], ["/semantic-search", "Semantic Search", Search]] as const;
  return <div className="mobile-nav-layer lg:hidden">
    <button type="button" className="mobile-nav-backdrop" aria-label="Close navigation menu" onClick={onClose} />
    <nav className="mobile-nav-drawer" aria-label="Workspace navigation" role="dialog" aria-modal="true">
      <div className="mobile-drawer-heading"><span className="mobile-drawer-brand">PAPERPULSE <small>WORKSPACE</small></span><button type="button" className="mobile-drawer-close" onClick={onClose} aria-label="Close navigation"><X className="h-5 w-5" /></button></div>
      <div className="space-y-1">{links.map(([href, label, Icon]) => <Link key={href} href={href} onClick={onClose} aria-current={active === href ? "page" : undefined} className={`side-nav-link${active === href ? " is-active" : ""}`}><Icon className="h-4 w-4" /><span className="flex-1">{label}</span>{href === "/document-inspector" && reviewCount > 0 && <span className="sidebar-review-badge">{reviewCount}</span>}</Link>)}</div>
      <div className="mt-auto border-t border-slate-100 pt-4"><AccountCard /><Attribution /></div>
    </nav>
  </div>;
}

function AccountCard() {
  const auth = usePaperPulseAuth();
  const email = auth?.email ?? "Signed in";
  const name = auth?.fullName ?? email.split("@")[0].replace(/[._-]+/g, " ");
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "U";
  return <div className="sidebar-account-card" aria-label={`Signed in as ${email}`}>
    <span className="sidebar-account-avatar" aria-hidden="true">{initials}</span>
    <span className="sidebar-account-copy"><span className="sidebar-account-name" title={name}>{name}</span><span className="sidebar-account-email" title={email}>{email}</span></span>
    <button type="button" className="sidebar-signout" onClick={() => void auth?.signOut()} aria-label="Sign out of PaperPulse" title="Sign out"><LogOut className="h-4 w-4" /></button>
  </div>;
}

function Attribution() {
  return <p className="sidebar-attribution">© 2026 PaperPulse — Tansiv Jubayer. All rights reserved.</p>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600">{eyebrow}</p><h1 className="page-heading-title font-bold text-slate-900">{title}</h1><p className="mt-2 max-w-3xl text-sm text-slate-500">{description}</p></div>{action}</div>;
}

function BatchUploadPage() {
  const [files, setFiles] = useState<File[]>([]); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const submit = async () => { if (!files.length) return; setBusy(true); setMessage(""); try { const result = await uploadFiles(files); setMessage(result.message); setFiles([]); } catch (e) { setMessage(String(e)); } finally { setBusy(false); } };
  return <WorkspaceShell active="/batch-upload"><PageHeading eyebrow="Document intake" title="Batch upload" description="Upload multiple files and follow each document through the processing pipeline." action={<Link href="/" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600">Upload history</Link>} /><div className="rounded-2xl border border-dashed border-blue-300 bg-blue-50/30 p-10 text-center"><Upload className="mx-auto h-8 w-8 text-blue-600" /><h2 className="mt-4 text-lg font-semibold">Drag and drop your files here</h2><p className="mt-2 text-sm text-slate-500">Multiple files supported | 100 MB maximum per file</p><input id="batch-files" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,.xlsx,.xls,.csv,.docx,.txt" className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files || []))} /><label htmlFor="batch-files" className="mt-5 inline-flex cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">Browse files</label><p className="mt-4 text-xs text-slate-400">PDF | JPG | PNG | TIFF | XLSX | XLS | CSV | DOCX | TXT</p></div>{files.length > 0 && <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><p className="font-semibold">{files.length} files ready</p><ul className="mt-3 space-y-2 text-sm text-slate-600">{files.map((file) => <li key={file.name} className="flex justify-between"><span>{file.name}</span><span>{Math.ceil(file.size / 1024)} KB</span></li>)}</ul><button onClick={submit} disabled={busy} className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Uploading..." : "Start processing"}</button></div>}{message && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}</WorkspaceShell>;
}

function SemanticSearchPage() {
  const [query, setQuery] = useState(""); const [results, setResults] = useState<Array<{ score: number | null; document: DocumentSummary }>>([]); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const run = async () => { if (!query.trim()) return; setBusy(true); setError(""); try { const data = await searchDocuments({ q: query.trim(), mode: "semantic" }); setResults(data.results); } catch (e) { setError(String(e)); } finally { setBusy(false); } };
  return <WorkspaceShell active="/semantic-search"><PageHeading eyebrow="Document discovery" title="Search hub" description="Find specific records or search by meaning across your indexed documents." action={<button onClick={run} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">Search</button>} /><div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex gap-3"><input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()} placeholder="Search invoices by meaning..." className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" /><button onClick={run} disabled={busy} className="rounded-lg border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700">{busy ? "Searching..." : "AI semantic search"}</button></div></div>{error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Search failed: {error}</p>}<div className="mt-5 space-y-3">{results.map(({ document: d, score }) => <Link href={`/document-inspector?id=${d.id}`} key={d.id} className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300"><div className="flex justify-between"><b>{d.filename}</b><span className="text-xs text-blue-600">{score ? `${Math.round(score * 100)}% match` : "Indexed"}</span></div><p className="mt-2 text-sm text-slate-500">{d.supplier_name || "Unknown supplier"} | {d.file_type.toUpperCase()} | {d.status}</p></Link>)}{!results.length && <div className="rounded-xl border border-dashed border-slate-300 p-12 text-center text-sm text-slate-500">{busy ? "Searching your documents..." : query ? "No matching documents found." : "Enter a query to search your processed documents."}</div>}</div></WorkspaceShell>;
}
function CrossVerificationPage() {
  const [data, setData] = useState<CrossVerifyResponse | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const run = async () => { setBusy(true); setError(""); try { setData(await runCrossVerify()); } catch (e) { setError(String(e)); } finally { setBusy(false); } };
  useEffect(() => { void run(); }, []);
  return <WorkspaceShell active="/cross-verification"><PageHeading eyebrow="Audit workspace" title="Cross-verification" description="Compare completed invoices against related PDFs, spreadsheets, or receipts." action={<button onClick={run} disabled={busy} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Checking..." : "Refresh comparison"}</button>} />{error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Could not load comparisons: {error}</p>}<div className="grid grid-cols-3 gap-3"><Metric label="Matched records" value={data?.matched_pairs ?? 0} /><Metric label="Open discrepancies" value={data?.discrepancy_count ?? 0} /><Metric label="Invoices checked" value={data ? data.total_invoices_checked : "-"} /></div><div className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Invoice cross-check</h2><div className="mt-4 space-y-3">{data?.discrepancies.map((d, i) => <div key={i} className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm"><b>{d.invoice_number} | {d.field}</b><p className="mt-1 text-amber-800">{d.message}</p><div className="mt-2 grid gap-1 text-xs text-slate-600 sm:grid-cols-2"><span>{d.doc_a_filename}: {String(d.value_a ?? "-")}</span><span>{d.doc_b_filename}: {String(d.value_b ?? "-")}</span></div></div>)}{busy && <p className="py-8 text-center text-sm text-slate-500">Comparing completed documents...</p>}{!busy && data && data.matched_pairs === 0 && <p className="py-12 text-center text-sm text-slate-500">No comparable invoice pairs yet. Upload and process two or more documents that share an invoice number.</p>}{!busy && data && data.matched_pairs > 0 && !data.discrepancies.length && <p className="py-12 text-center text-sm text-emerald-700">{data.matched_pairs} document pairs checked. No discrepancies found.</p>}</div></div></WorkspaceShell>;
}
function Metric({ label, value }: { label: string; value: string | number }) { return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div>; }

function InspectorPage() {
  const [id, setId] = useState(""); const [doc, setDoc] = useState<DocumentDetail | null>(null); const [docs, setDocs] = useState<DocumentSummary[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [aiReview, setAiReview] = useState<Awaited<ReturnType<typeof fetchAIReview>> | null>(null); const [aiBusy, setAiBusy] = useState(false); const [aiError, setAiError] = useState("");
  const selectDocument = async (value: string) => { setId(value); setDoc(null); setAiReview(null); setAiError(""); setError(""); if (!value) return; setBusy(true); try { setDoc(await fetchDocumentDetail(value)); } catch (e) { setError(String(e)); } finally { setBusy(false); } };
  const requestAIReview = async () => { if (!id) return; setAiBusy(true); setAiError(""); setAiReview(null); try { setAiReview(await fetchAIReview(id)); } catch (e) { setAiError(e instanceof Error ? e.message.replace(/^Error: /, "") : "AI review failed."); } finally { setAiBusy(false); } };
  useEffect(() => { let alive = true; const selected = new URLSearchParams(window.location.search).get("id") || ""; listDocuments().then((items) => { if (!alive) return; setDocs(items); if (selected) void selectDocument(selected); }).catch((e) => { if (alive) setError(String(e)); }); return () => { alive = false; }; }, []);
  return <WorkspaceShell active="/document-inspector"><PageHeading eyebrow="Document review" title="Document inspector" description={doc ? `${doc.filename} - ${doc.page_count} pages` : "Select an uploaded file to review extracted fields, validation, and source text."} action={<Link href="/" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600">Back to files</Link>} /><div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><label htmlFor="inspect-select" className="text-sm font-medium">Document</label><select id="inspect-select" aria-label="Choose a document to inspect" value={id} onChange={(e) => void selectDocument(e.target.value)} className="min-w-0 flex-1"><option value="">Choose an uploaded document...</option>{docs.map((item) => <option key={item.id} value={item.id}>{item.filename} - {item.status}</option>)}</select></div>{error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Could not load document: {error}</p>}{busy && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">Loading document details...</p>}{!busy && !id && <p className="rounded-xl border border-dashed bg-white p-12 text-center text-sm text-slate-500">No document selected. Choose one above or open it from the dashboard.</p>}{doc && <><section className="mb-5 rounded-xl border border-sky-200 bg-sky-50/80 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-sky-600" /> AI review assistant</h2><p className="mt-1 text-sm text-slate-600">Gemini explains extracted values and validation flags; it does not change the invoice.</p></div><button type="button" onClick={() => void requestAIReview()} disabled={aiBusy || doc.status !== "completed"} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><Sparkles className="h-4 w-4" />{aiBusy ? "Reviewing..." : aiReview ? "Refresh review" : "Generate review"}</button></div>{aiError && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{aiError}</p>}{aiBusy && <p className="mt-3 text-sm text-slate-600" aria-live="polite">Gemini is reviewing extracted values and validation results...</p>}{aiReview && <div className="mt-4 border-t border-sky-200 pt-4"><p className="text-sm leading-6 text-slate-800">{aiReview.summary}</p><div className="mt-3 grid gap-4 md:grid-cols-2"><div><h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">Review points</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{aiReview.review_points.map((item, index) => <li key={index}>{item}</li>)}</ul></div><div><h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">Suggested checks</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{aiReview.suggested_actions.map((item, index) => <li key={index}>{item}</li>)}</ul></div></div><p className="mt-3 text-xs text-slate-500">{aiReview.disclaimer}</p></div>}</section><div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]"><section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Extracted fields</h2><dl className="mt-4 grid grid-cols-2 gap-3">{[["Invoice #",doc.invoice_number],["Date",doc.invoice_date],["Supplier",doc.supplier_name],["Customer",doc.customer_name],["Subtotal",doc.subtotal],["Tax",doc.tax],["Total",doc.total],["Currency",doc.currency]].map(([label,value])=><div key={String(label)} className="rounded-lg border border-slate-100 bg-slate-50 p-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-semibold">{value ?? "-"}</dd></div>)}</dl>{doc.structured_data?.line_items?.length ? <><h3 className="mt-6 font-semibold">Line items</h3><div className="mt-2 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="py-2">Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>{doc.structured_data.line_items.map((line,i)=><tr key={i} className="border-b border-slate-100"><td className="py-2">{line.description || "-"}</td><td>{line.quantity ?? "-"}</td><td>{line.unit_price ?? "-"}</td><td>{line.amount ?? "-"}</td></tr>)}</tbody></table></div></> : null}</section><section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Validation</h2><div className="mt-4 space-y-2">{doc.validation_errors.map((issue,i)=><div key={i} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800"><b>{issue.code}</b><p>{issue.message}</p></div>)}{!doc.validation_errors.length && <p className="text-sm text-emerald-700">No validation issues.</p>}</div></section><section className="rounded-xl border bg-white p-5 lg:col-span-2"><h2 className="font-semibold">Source text by page</h2>{doc.page_texts?.length ? <div className="mt-3 space-y-3">{doc.page_texts.map((page)=><details key={page.page_number} className="rounded-lg border"><summary className="cursor-pointer px-3 py-2 text-sm font-medium">Page {page.page_number} - {page.extraction_method}</summary><pre className="max-h-72 overflow-auto whitespace-pre-wrap border-t p-3 text-xs leading-5 text-slate-600">{page.text_content || "No text extracted for this page."}</pre></details>)}</div> : <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap text-xs leading-5 text-slate-600">{doc.extracted_text || "No extracted text available."}</pre>}</section></div></>}</WorkspaceShell>;
}
export default function HomePage() {
  const pathname = usePathname();
  if (pathname === "/batch-upload") return <BatchUploadPage />;
  if (pathname === "/document-inspector") return <InspectorPage />;
  if (pathname === "/cross-verification") return <CrossVerificationPage />;
  if (pathname === "/semantic-search") return <SemanticSearchPage />;
  return <DashboardPage />;
}




