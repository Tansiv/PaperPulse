export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function authHeaders(extra?: HeadersInit): HeadersInit {
  const token = typeof window !== "undefined" ? window.sessionStorage.getItem("docintel_access_token") : null;
  return { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra };
}

export interface LineItem {
  description: string | null;
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
}

export interface ValidationIssue {
  code: string;
  severity: "error" | "warning" | "info";
  field: string | null;
  message: string;
  expected?: unknown;
  actual?: unknown;
}

export interface ProcessingHistoryItem {
  id: number;
  stage: string;
  status: string;
  message: string;
  details?: Record<string, unknown> | null;
  created_at: string;
}

export interface DocumentSummary {
  id: string;
  filename: string;
  file_type: string;
  file_size: number;
  page_count: number;
  status: string;
  validation_status: string;
  needs_review: boolean;
  processing_time_ms: number | null;
  error_message: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  currency: string | null;
  validation_error_count: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  sha256: string;
  extracted_text: string | null;
  page_texts: Array<{
    page_number: number;
    extraction_method: string;
    text_content: string | null;
    ocr_confidence: number | null;
  }>;
  structured_data: {
    invoice_number: string | null;
    invoice_date: string | null;
    supplier_name: string | null;
    customer_name: string | null;
    subtotal: number | null;
    tax: number | null;
    total: number | null;
    currency: string | null;
    line_items: LineItem[];
    confidence: Record<string, number>;
    extraction_method: string;
  } | null;
  validation_errors: ValidationIssue[];
  processing_history: ProcessingHistoryItem[];
}

export interface StatsResponse {
  total: number;
  queued: number;
  processing: number;
  completed: number;
  failed: number;
  needs_review: number;
  avg_processing_time_ms: number | null;
  file_types: Record<string, number>;
  success_rate_pct: number;
  recent_uploads: Array<{ id: string; filename: string; file_type: string; status: string; created_at: string }>;
}

export interface CrossVerifyDiscrepancy {
  invoice_number: string;
  comparison_type: string;
  doc_a_id: string;
  doc_a_filename: string;
  doc_a_type: string;
  doc_b_id: string;
  doc_b_filename: string;
  doc_b_type: string;
  field: string;
  value_a: unknown;
  value_b: unknown;
  severity: "error" | "warning";
  message: string;
}

export interface CrossVerifyResponse {
  total_invoices_checked: number;
  matched_pairs: number;
  discrepancy_count: number;
  discrepancies: CrossVerifyDiscrepancy[];
}

export interface AIReviewResponse {
  summary: string;
  review_points: string[];
  suggested_actions: string[];
  disclaimer: string;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchStats(): Promise<StatsResponse> {
  const res = await fetch(`${API_BASE}/api/stats`, { cache: "no-store", headers: authHeaders() });
  return handleJson<StatsResponse>(res);
}

export async function uploadFiles(files: File[]): Promise<{
  batch_id: string;
  documents: DocumentSummary[];
  message: string;
}> {
  const form = new FormData();
  for (const f of files) {
    form.append("files", f);
  }
  const res = await fetch(`${API_BASE}/api/documents/upload`, {
    method: "POST",
    body: form,
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function searchDocuments(params: {
  q?: string;
  mode?: "keyword" | "semantic" | "hybrid";
  status?: string;
  file_type?: string;
  validation_status?: string;
  needs_review?: boolean;
}): Promise<{
  total: number;
  mode: string;
  results: Array<{ score: number | null; document: DocumentSummary }>;
}> {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.mode) qs.set("mode", params.mode);
  if (params.status) qs.set("status", params.status);
  if (params.file_type) qs.set("file_type", params.file_type);
  if (params.validation_status) qs.set("validation_status", params.validation_status);
  if (params.needs_review !== undefined) {
    qs.set("needs_review", String(params.needs_review));
  }
  const res = await fetch(`${API_BASE}/api/documents/search?${qs.toString()}`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function listDocuments(limit = 100): Promise<DocumentSummary[]> {
  const qs = new URLSearchParams({ limit: String(limit) });
  const res = await fetch(`${API_BASE}/api/documents?${qs}`, { cache: "no-store", headers: authHeaders() });
  return handleJson<DocumentSummary[]>(res);
}

export async function fetchDocumentDetail(id: string): Promise<DocumentDetail> {
  const res = await fetch(`${API_BASE}/api/documents/${id}`, { cache: "no-store", headers: authHeaders() });
  return handleJson<DocumentDetail>(res);
}

export async function fetchAIReview(id: string): Promise<AIReviewResponse> {
  const res = await fetch(`${API_BASE}/api/documents/${id}/ai-review`, {
    method: "POST",
    headers: authHeaders(),
  });
  return handleJson<AIReviewResponse>(res);
}

export async function saveCorrections(
  id: string,
  payload: Record<string, unknown>
): Promise<DocumentDetail> {
  const res = await fetch(`${API_BASE}/api/documents/${id}/corrections`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  return handleJson<DocumentDetail>(res);
}

export async function reprocessDocument(id: string): Promise<DocumentSummary> {
  const res = await fetch(`${API_BASE}/api/documents/${id}/reprocess`, {
    method: "POST",
    headers: authHeaders(),
  });
  return handleJson<DocumentSummary>(res);
}

export async function reprocessFailed(): Promise<{
  requeued_count: number;
  document_ids: string[];
}> {
  const res = await fetch(`${API_BASE}/api/documents/reprocess-failed`, {
    method: "POST",
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/documents/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
}

export async function runCrossVerify(): Promise<CrossVerifyResponse> {
  const res = await fetch(`${API_BASE}/api/cross-verify`, { cache: "no-store", headers: authHeaders() });
  return handleJson<CrossVerifyResponse>(res);
}
