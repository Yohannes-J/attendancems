"use client";

import { useRef, useState } from "react";
import Modal from "@/components/Modal";
import toast from "react-hot-toast";

interface ImportRow {
  name: string;
  studentId: string;
  email?: string;
  batch?: string;
  section?: string;
  departmentName?: string;
  schoolName?: string;
  departmentId?: string;
}

interface PreviewRow extends ImportRow {
  _rowNum: number;
  _error?: string;
}

const REQUIRED_COLS = ["name", "studentId"] as const;
// Columns the user may include; aliases normalised below
const ALIASES: Record<string, keyof ImportRow> = {
  "name": "name",
  "full name": "name",
  "student name": "name",
  "studentid": "studentId",
  "student id": "studentId",
  "id": "studentId",
  "email": "email",
  "year": "batch",
  "batch": "batch",
  "section": "section",
  "department": "departmentName",
  "dept": "departmentName",
  "department name": "departmentName",
  "school": "schoolName",
  "school name": "schoolName",
};

function normaliseHeader(h: string): keyof ImportRow | null {
  return ALIASES[h.trim().toLowerCase()] ?? null;
}

export default function ImportStudentsModal({
  open,
  onClose,
  lockedDeptId,
  lockedDeptName,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  lockedDeptId?: string;
  lockedDeptName?: string;
  onImported: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<{ created: number; skipped: number; errors: { row: number; studentId: string; reason: string }[] } | null>(null);

  function reset() {
    setPreview([]);
    setFileName("");
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    setParsing(true);

    const XLSX = await import("xlsx");
    const ab = await file.arrayBuffer();
    const wb = XLSX.read(ab, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawRows: Record<string, string>[] = XLSX.utils.sheet_to_json(ws, { defval: "" });

    if (rawRows.length === 0) {
      toast.error("The file is empty or has no rows.");
      setParsing(false);
      return;
    }

    const parsed: PreviewRow[] = rawRows.map((raw, i) => {
      const row: PreviewRow = { name: "", studentId: "", _rowNum: i + 2 };
      for (const [key, val] of Object.entries(raw)) {
        const field = normaliseHeader(key);
        if (field) (row as unknown as Record<string, string>)[field] = String(val).trim();
      }
      if (lockedDeptId) row.departmentId = lockedDeptId;
      if (!row.name) row._error = "Missing name";
      else if (!row.studentId) row._error = "Missing student ID";
      return row;
    });

    setPreview(parsed);
    setParsing(false);
  }

  async function handleImport() {
    if (!preview.length) return;
    const valid = preview.filter((r) => !r._error);
    if (!valid.length) { toast.error("No valid rows to import."); return; }
    setImporting(true);

    const rows: ImportRow[] = valid.map(({ _rowNum: _r, _error: _e, ...rest }) => rest);

    const res = await fetch("/api/students/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });

    setImporting(false);
    if (!res.ok) {
      let msg = "Import failed";
      try { const d = await res.json(); if (d?.error) msg = d.error; } catch { /* empty */ }
      toast.error(msg);
      return;
    }

    const data = await res.json();
    setResult(data);
    if (data.created > 0) {
      toast.success(`Imported ${data.created} student${data.created !== 1 ? "s" : ""} successfully.`);
      onImported();
    } else {
      toast.error("No students were imported.");
    }
  }

  // ── Template download ──────────────────────────────────────────────────────
  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const headers = lockedDeptId
      ? ["Name", "StudentID", "Email", "Year", "Section"]
      : ["Name", "StudentID", "Email", "Year", "Section", "Department", "School"];
    const example = lockedDeptId
      ? ["John Doe", "STU001", "john@example.com", "3rd Year", "1"]
      : ["John Doe", "STU001", "john@example.com", "3rd Year", "1", "Software Engineering", "School of Technology"];
    const ws = XLSX.utils.aoa_to_sheet([headers, example]);
    ws["!cols"] = headers.map(() => ({ wch: 22 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "student_import_template.xlsx");
  }

  const validCount = preview.filter((r) => !r._error).length;
  const errorCount = preview.filter((r) => !!r._error).length;

  return (
    <Modal open={open} title="Import Students from Excel / CSV" onClose={() => { reset(); onClose(); }}>
      <div className="space-y-4">

        {/* Instructions */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-800 space-y-1">
          <p className="font-semibold">Required columns: <span className="font-mono">Name, StudentID</span></p>
          <p>Optional: <span className="font-mono">Email, Year, Section{!lockedDeptId ? ", Department, School" : ""}</span></p>
          {lockedDeptId && (
            <p className="text-blue-600">Department is fixed to <strong>{lockedDeptName}</strong> — no Department column needed.</p>
          )}
          <p>Year values: <span className="font-mono">1st Year, 2nd Year, 3rd Year, 4th Year, 5th Year</span></p>
          <p>Accepts <span className="font-mono">.xlsx</span> and <span className="font-mono">.csv</span> files.</p>
        </div>

        {/* Template + file picker */}
        <div className="flex flex-wrap gap-3 items-center">
          <button
            type="button"
            onClick={downloadTemplate}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-green-500 text-green-700 text-sm font-medium hover:bg-green-50 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
            </svg>
            Download Template
          </button>
          <label className="flex items-center gap-2 px-4 py-2 rounded-lg border border-indigo-500 text-indigo-700 text-sm font-medium hover:bg-indigo-50 cursor-pointer transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            {fileName ? fileName : "Choose File (.xlsx / .csv)"}
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFile}
              className="hidden"
            />
          </label>
          {fileName && (
            <button type="button" onClick={reset} className="text-gray-400 hover:text-gray-600 text-sm">× Clear</button>
          )}
        </div>

        {/* Parsing spinner */}
        {parsing && (
          <p className="text-sm text-gray-400 animate-pulse">Reading file…</p>
        )}

        {/* Preview table */}
        {preview.length > 0 && !result && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-gray-700">
                Preview — {preview.length} rows
                {validCount > 0 && <span className="ml-2 text-green-600 font-semibold">{validCount} valid</span>}
                {errorCount > 0 && <span className="ml-2 text-red-500 font-semibold">{errorCount} with errors</span>}
              </p>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-gray-200 text-xs">
              <table className="w-full">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left text-gray-500 font-medium">#</th>
                    <th className="px-3 py-2 text-left text-gray-500 font-medium">Name</th>
                    <th className="px-3 py-2 text-left text-gray-500 font-medium">ID</th>
                    <th className="px-3 py-2 text-left text-gray-500 font-medium">Year</th>
                    <th className="px-3 py-2 text-left text-gray-500 font-medium">Sec</th>
                    {!lockedDeptId && <th className="px-3 py-2 text-left text-gray-500 font-medium">Dept</th>}
                    <th className="px-3 py-2 text-left text-gray-500 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {preview.map((r) => (
                    <tr key={r._rowNum} className={r._error ? "bg-red-50" : "bg-white"}>
                      <td className="px-3 py-1.5 text-gray-400">{r._rowNum}</td>
                      <td className="px-3 py-1.5 font-medium text-gray-800 max-w-[120px] truncate">{r.name || <span className="text-red-400">—</span>}</td>
                      <td className="px-3 py-1.5 font-mono text-gray-600">{r.studentId || <span className="text-red-400">—</span>}</td>
                      <td className="px-3 py-1.5 text-gray-500">{r.batch || "—"}</td>
                      <td className="px-3 py-1.5 text-gray-500">{r.section ? `Sec ${r.section}` : "—"}</td>
                      {!lockedDeptId && <td className="px-3 py-1.5 text-gray-500 max-w-[100px] truncate">{r.departmentName || "—"}</td>}
                      <td className="px-3 py-1.5">
                        {r._error
                          ? <span className="text-red-500 font-medium">⚠ {r._error}</span>
                          : <span className="text-green-600 font-medium">✓ OK</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Import result */}
        {result && (
          <div className={`rounded-lg p-4 border ${result.created > 0 ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
            <p className="text-sm font-semibold text-gray-800 mb-1">
              Import complete — {result.created} created, {result.skipped} skipped
            </p>
            {result.errors.length > 0 && (
              <div className="mt-2 max-h-32 overflow-y-auto space-y-0.5">
                {result.errors.map((e, i) => (
                  <p key={i} className="text-xs text-red-600">
                    Row {e.row} ({e.studentId || "?"}): {e.reason}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={() => { reset(); onClose(); }}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
          >
            {result ? "Close" : "Cancel"}
          </button>
          {!result && validCount > 0 && (
            <button
              type="button"
              onClick={handleImport}
              disabled={importing}
              className="px-5 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {importing ? "Importing…" : `Import ${validCount} student${validCount !== 1 ? "s" : ""}`}
            </button>
          )}
          {result && result.created > 0 && (
            <button
              type="button"
              onClick={() => { reset(); onClose(); }}
              className="px-5 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
