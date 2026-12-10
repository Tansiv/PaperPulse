"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  GitCompare,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Sparkles,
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
  fetchStats,
  reprocessDocument,
  reprocessFailed,
  runCrossVerify,
  saveCorrections,
  searchDocuments,
  uploadFiles,
} from "@/lib/api";

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    completed: "bg-emerald-100 text-emerald-800 border-emerald-200",
    processing: "bg-blue-100 text-blue-800 border-blue-200 animate-pulse",
    queued: "bg-amber-100 text-amber-800 border-amber-200",
    failed: "bg-rose-100 text-rose-800 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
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
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" /> Valid
      </span>
    );
  }
  if (status === "needs_review" || needsReview) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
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

export default function HomePage() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [docs, setDocs] = useState<Array<{ score: number | null; document: DocumentSummary }>>([]);
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);
  const [activeTab, setActiveTab] = useState<"fields" | "validation" | "text" | "history">("fields");

  // Search & filters
  const [query, setQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"hybrid" | "keyword" | "semantic">("hybrid");
  const [statusFilter, setStatusFilter] = useState("");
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
          needs_review: reviewOnly ? true : undefined,
        }),
      ]);
      setStats(s);
      setDocs(res.results);
    } catch (err) {
      console.error("Failed to fetch documents", err);
    }
  }, [query, searchMode, statusFilter, reviewOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll automatically while jobs are queued or processing
  useEffect(() => {
    const hasActive = docs.some(
      (d) => d.document.status === "queued" || d.document.status === "processing"
    );
    if (!hasActive) return;
    const timer = setInterval(loadData, 1500);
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
    await reprocessDocument(id);
    setBanner({ type: "ok", text: "Document re-queued for processing." });
    await loadData();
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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold shadow-sm">
              DI
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight">DocIntel AI</h1>
              <p className="text-xs text-slate-500">
                Multi-Format OCR, AI Extraction, Validation & Semantic Search
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCrossVerify}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition"
            >
              <GitCompare className="w-4 h-4" />
              Cross-Verify PDF/Excel
            </button>
            <button
              onClick={handleReprocessAllFailed}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 transition"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Failed
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {banner && (
          <div
            className={`flex items-center justify-between px-4 py-2.5 rounded-lg text-sm border ${
              banner.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Total Documents</p>
            <p className="text-2xl font-bold mt-1">{stats?.total ?? 0}</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Completed</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {stats?.completed ?? 0}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Needs Review</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">
              {stats?.needs_review ?? 0}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <p className="text-xs text-slate-500">Failed</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">
              {stats?.failed ?? 0}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs col-span-2 sm:col-span-1">
            <p className="text-xs text-slate-500">Avg Latency</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">
              {stats?.avg_processing_time_ms !== null && stats?.avg_processing_time_ms !== undefined
                ? `${Math.round(stats.avg_processing_time_ms)} ms`
                : "—"}
            </p>
          </div>
        </div>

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
          className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
            isDragging
              ? "border-indigo-500 bg-indigo-50/70"
              : "border-slate-300 bg-white hover:border-indigo-400"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,.xlsx,.xls,.csv"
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
            Supports PDF (digital & scanned), JPG, PNG, TIFF, XLSX, XLS, and CSV
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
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
            className="text-sm border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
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
          <div className={`${selectedDoc ? "lg:col-span-7" : "lg:col-span-12"} bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs`}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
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
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No documents found. Upload files above to begin processing.
                      </td>
                    </tr>
                  ) : (
                    docs.map(({ document: d, score }) => (
                      <tr
                        key={d.id}
                        onClick={() => openDocument(d.id)}
                        className={`cursor-pointer hover:bg-slate-50 transition ${
                          selectedDoc?.id === d.id ? "bg-indigo-50/50" : ""
                        }`}
                      >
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
  );
}
