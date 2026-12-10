"use client";

import { useEffect, useState } from "react";
import Modal from "@/components/Modal";
import ImportStudentsModal from "@/components/ImportStudentsModal";
import toast from "react-hot-toast";

interface School { _id: string; name: string; }
interface Department { _id: string; name: string; school: School; }
interface Course { _id: string; name: string; code: string; department: { _id: string } | string; }
interface Student {
  _id: string;
  name: string;
  studentId: string;
  email?: string;
  phone?: string;
  block?: string;
  dormNumber?: string;
  batch?: string;
  section?: string;
  school: School;
  department: Department;
  enrolledCourses: Course[];
}

const BATCH_OPTIONS = ["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year"];
const SECTION_OPTIONS = ["1", "2", "3", "4"];

const PAGE_SIZE_OPTIONS = [8, 10, 15, 25, 50];

export default function StudentsManager({
  lockedDeptId,
  lockedDeptName,
}: {
  lockedDeptId?: string;
  lockedDeptName?: string;
}) {
  const isLocked = Boolean(lockedDeptId);
  const [students, setStudents] = useState<Student[]>([]);
  const [deptCounts, setDeptCounts] = useState<Record<string, number>>({});
  const [schools, setSchools] = useState<School[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingList, setLoadingList] = useState(false);

  // View state: null = cards view, string = selected dept id
  const [selectedDept, setSelectedDept] = useState<string | null>(lockedDeptId ?? null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState({
    name: "", studentId: "", email: "", phone: "",
    block: "", dormNumber: "", batch: "", section: "",
    school: "", department: "", enrolledCourses: [] as string[],
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [importOpen, setImportOpen] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [countsRes, schRes, dRes, cRes] = await Promise.all([
        fetch("/api/students/counts"),
        fetch("/api/schools"),
        fetch("/api/departments"),
        fetch("/api/courses"),
      ]);
      if (countsRes.ok) setDeptCounts(await countsRes.json());
      if (schRes.ok) setSchools(await schRes.json());
      if (dRes.ok) setDepartments(await dRes.json());
      if (cRes.ok) setCourses(await cRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const [refreshKey, setRefreshKey] = useState(0);
  function refreshStudents() { setRefreshKey((k) => k + 1); }

  // Fetch students from the SERVER filtered by department + batch + section
  // (no longer loads the whole student list at once)
  useEffect(() => {
    if (!selectedDept) { setStudents([]); return; }
    setLoadingList(true);
    const params = new URLSearchParams({ department: selectedDept });
    if (batchFilter) params.set("batch", batchFilter);
    if (sectionFilter) params.set("section", sectionFilter);

    fetch(`/api/students?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => { setStudents(data); setLoadingList(false); })
      .catch(() => setLoadingList(false));
  }, [selectedDept, batchFilter, sectionFilter, refreshKey]);

  // Reset page when search, page size, or filters change
  useEffect(() => { setPage(1); }, [search, selectedDept, batchFilter, sectionFilter, pageSize]);

  // Keep the page in range when the list shrinks
  useEffect(() => { setPage((p) => Math.min(p, Math.max(1, Math.ceil(searchFiltered.length / pageSize)))); }, [pageSize]);

  function getCourseIdsForDept(deptId: string): string[] {
    return courses
      .filter((c) => {
        const dId = typeof c.department === "string" ? c.department : c.department?._id;
        return dId === deptId;
      })
      .map((c) => c._id);
  }

  function openAdd() {
    setEditing(null);
    const deptId = isLocked ? lockedDeptId! : (selectedDept ?? "");
    setForm({
      name: "", studentId: "", email: "", phone: "", block: "", dormNumber: "",
      batch: "", section: "",
      school: !isLocked
        ? (deptId ? (departments.find((d) => d._id === deptId)?.school?._id ?? "") : "")
        : "",
      department: deptId,
      enrolledCourses: deptId ? getCourseIdsForDept(deptId) : [],
    });
    setError("");
    setModalOpen(true);
  }

  function openEdit(s: Student) {
    setEditing(s);
    setForm({
      name: s.name, studentId: s.studentId, email: s.email ?? "",
      phone: s.phone ?? "", block: s.block ?? "", dormNumber: s.dormNumber ?? "",
      batch: s.batch ?? "", section: s.section ?? "",
      school: isLocked ? "" : (s.school?._id ?? ""),
      department: isLocked ? (lockedDeptId ?? "") : (s.department?._id ?? ""),
      enrolledCourses: s.enrolledCourses.map((c) => c._id),
    });
    setError("");
    setModalOpen(true);
  }

  function handleSchoolChange(schoolId: string) {
    setForm((f) => ({ ...f, school: schoolId, department: "", enrolledCourses: [] }));
  }

  function handleDeptChange(deptId: string) {
    setForm((f) => ({ ...f, department: deptId, enrolledCourses: getCourseIdsForDept(deptId) }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const url = editing ? `/api/students/${editing._id}` : "/api/students";
    const method = editing ? "PUT" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (!res.ok) {
      // The error body may be empty or non-JSON (e.g. a 500 with no payload)
      let message = `Request failed (${res.status})`;
      try {
        const d = await res.json();
        if (d?.error) message = d.error;
      } catch { /* empty body — keep the default message */ }
      setError(message);
      toast.error(message);
      return;
    }
    toast.success(editing ? "Student updated" : "Student registered");
    setModalOpen(false);
    // Refresh both the counts (card numbers) and the student list
    fetch("/api/students/counts").then((r) => r.ok && r.json()).then((d) => d && setDeptCounts(d));
    refreshStudents();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this student?")) return;
    const res = await fetch(`/api/students/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Student deleted");
      fetch("/api/students/counts").then((r) => r.ok && r.json()).then((d) => d && setDeptCounts(d));
      refreshStudents();
    }
    else toast.error("Failed to delete");
  }

  // ── Derived data ──────────────────────────────────────────────
  // Students in selected department, filtered by search + batch + section, paginated
  const searchFiltered = students.filter((s) =>
    (!search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.studentId.toLowerCase().includes(search.toLowerCase()) ||
      (s.email ?? "").toLowerCase().includes(search.toLowerCase()))
  );

  const totalPages = Math.max(1, Math.ceil(searchFiltered.length / pageSize));
  const paginated = searchFiltered.slice((page - 1) * pageSize, page * pageSize);

  // Windowed page numbers — at most 7 buttons at a time
  const pageWindow = (() => {
    const max = 7;
    if (totalPages <= max) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const start = Math.max(1, Math.min(page - 3, totalPages - max + 1));
    return Array.from({ length: max }, (_, i) => start + i);
  })();

  const selectedDeptObj = departments.find((d) => d._id === selectedDept);
  const filteredDepts = form.school
    ? departments.filter((d) => d.school?._id === form.school)
    : departments;

  // All departments for the cards view
  const deptCards = departments;

  return (
    <div className="p-4 md:p-8">
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-6">
        <div>
          {selectedDept ? (
            <>
              <div className="flex items-center gap-2 mb-1">
                {!isLocked && (
                  <button
                    onClick={() => { setSelectedDept(null); setSearch(""); }}
                    className="text-indigo-600 hover:text-indigo-800 text-sm font-medium flex items-center gap-1"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                    All Departments
                  </button>
                )}
                <span className="text-gray-300 hidden sm:inline">/</span>
                <span className="text-sm font-semibold text-gray-700">{selectedDeptObj?.name ?? lockedDeptName}</span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">
                {selectedDeptObj?.name}
                <span className="ml-2 text-base font-normal text-gray-400">
                  — {searchFiltered.length} student{searchFiltered.length !== 1 ? "s" : ""}
                </span>
              </h1>
              <p className="text-sm text-gray-500 mt-0.5">{selectedDeptObj?.school?.name}</p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-gray-900">Students</h1>
              <p className="text-sm text-gray-500 mt-0.5">{Object.values(deptCounts).reduce((a, b) => a + b, 0)} registered students across {deptCards.length} departments</p>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setImportOpen(true)}
            className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-700 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            Import
          </button>
          <button
            onClick={openAdd}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Student
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 text-gray-400">Loading…</div>
      ) : !selectedDept ? (
        /* ── Department Cards View ── */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
          {deptCards.length === 0 ? (
            <p className="text-gray-400 col-span-4 text-center py-16">No departments yet. Add departments first.</p>
          ) : deptCards.map((dept) => {
            const count = deptCounts[dept._id] ?? 0;
            return (
              <button
                key={dept._id}
                onClick={() => { setSelectedDept(dept._id); setSearch(""); setPage(1); }}
                className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 text-left hover:shadow-md hover:border-indigo-200 transition-all group"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center group-hover:bg-indigo-600 transition-colors">
                    <svg className="w-5 h-5 text-indigo-600 group-hover:text-white transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <span className={`text-2xl font-bold ${count === 0 ? "text-gray-300" : "text-indigo-600"}`}>{count}</span>
                </div>
                <h3 className="font-semibold text-gray-900 text-sm leading-tight mb-1 group-hover:text-indigo-700 transition-colors">
                  {dept.name}
                </h3>
                <p className="text-xs text-gray-400">{dept.school?.name}</p>
                <div className="mt-3 flex items-center gap-1 text-xs text-indigo-500 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                  View students
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* ── Student List View (drill-down) ── */
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, ID, or email…"
              className="w-full max-w-sm border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Years</option>
              {BATCH_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Sections</option>
              {SECTION_OPTIONS.map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
            </select>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              title="Rows per page"
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>{n} / page</option>
              ))}
            </select>
          </div>

          {loadingList ? (
            <div className="text-center py-16 text-gray-400">Loading students…</div>
          ) : paginated.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              {search
                ? "No students match your search."
                : batchFilter || sectionFilter
                ? `No students in ${batchFilter ? batchFilter : ""}${batchFilter && sectionFilter ? " · " : ""}${sectionFilter ? `Section ${sectionFilter}` : ""}.`
                : "No students in this department yet."}
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">ID</th>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">Name</th>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">Email</th>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">Phone</th>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">Year</th>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">Section</th>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">Block</th>
                      <th className="text-left px-6 py-3 font-medium text-gray-600">Dorm No.</th>
                      <th className="text-right px-6 py-3 font-medium text-gray-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {paginated.map((s) => (
                      <tr key={s._id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-3"><span className="bg-gray-100 text-gray-700 text-xs font-mono px-2 py-0.5 rounded">{s.studentId}</span></td>
                        <td className="px-6 py-3 font-medium text-gray-900">{s.name}</td>
                        <td className="px-6 py-3 text-gray-500">{s.email || "—"}</td>
                        <td className="px-6 py-3 text-gray-500">{s.phone ?? "—"}</td>
                        <td className="px-6 py-3">
                          {s.batch
                            ? <span className="bg-blue-50 text-blue-600 text-xs px-2 py-0.5 rounded font-medium">{s.batch}</span>
                            : <span className="text-gray-400">—</span>}
                        </td>
                        <td className="px-6 py-3">
                          {s.section
                            ? <span className="bg-purple-50 text-purple-600 text-xs px-2 py-0.5 rounded font-medium">Sec {s.section}</span>
                            : <span className="text-gray-400">—</span>}
                        </td>
                        <td className="px-6 py-3 text-gray-500">{s.block ?? "—"}</td>
                        <td className="px-6 py-3 text-gray-500">{s.dormNumber ?? "—"}</td>
                        <td className="px-6 py-3 text-right space-x-2">
                          <button onClick={() => openEdit(s)} className="text-indigo-600 hover:text-indigo-800 font-medium">Edit</button>
                          <button onClick={() => handleDelete(s._id)} className="text-red-500 hover:text-red-700 font-medium">Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {/* Pagination inside desktop table */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-6 py-3 bg-gray-50 border-t border-gray-100">
                    <p className="text-xs text-gray-500">Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, searchFiltered.length)} of {searchFiltered.length}</p>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40">← Prev</button>
                      {pageWindow.map((p) => (
                        <button key={p} onClick={() => setPage(p)} className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${p === page ? "bg-indigo-600 text-white border-indigo-600" : "border-gray-200 text-gray-600 hover:bg-gray-100"}`}>{p}</button>
                      ))}
                      <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40">Next →</button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile cards */}
              <div className="md:hidden space-y-3">
                {paginated.map((s) => (
                  <div key={s._id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="bg-gray-100 text-gray-700 text-xs font-mono px-2 py-0.5 rounded">{s.studentId}</span>
                          <p className="font-semibold text-gray-900 text-sm">{s.name}</p>
                        </div>
                        {s.email && <p className="text-xs text-gray-500 truncate">{s.email}</p>}
                        <div className="flex gap-3 mt-1 text-xs text-gray-400">
                          {s.phone && <span>📞 {s.phone}</span>}
                          {s.batch && <span className="bg-blue-50 text-blue-600 px-1.5 rounded font-medium">{s.batch}</span>}
                          {s.section && <span className="bg-purple-50 text-purple-600 px-1.5 rounded font-medium">Sec {s.section}</span>}
                          {s.block && <span>Block {s.block}</span>}
                          {s.dormNumber && <span>Dorm {s.dormNumber}</span>}
                        </div>
                      </div>
                      <div className="flex gap-3 shrink-0">
                        <button onClick={() => openEdit(s)} className="text-indigo-600 hover:text-indigo-800 font-medium text-sm">Edit</button>
                        <button onClick={() => handleDelete(s._id)} className="text-red-500 hover:text-red-700 font-medium text-sm">Delete</button>
                      </div>
                    </div>
                  </div>
                ))}
                {/* Mobile pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between py-2">
                    <p className="text-xs text-gray-500">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, searchFiltered.length)} of {searchFiltered.length}</p>
                    <div className="flex gap-2">
                      <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40">← Prev</button>
                      <span className="px-3 py-1.5 text-xs text-gray-500">{page}/{totalPages}</span>
                      <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40">Next →</button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* ── Add/Edit Modal ── */}
      <Modal open={modalOpen} title={editing ? "Edit Student" : "Add Student"} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
              <input required value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. John Doe" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Student ID *</label>
              <input required value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. STU001" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email <span className="text-gray-400 font-normal">(optional)</span></label>
            <input type="email" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="john@student.com" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="+251911..." />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Block No.</label>
              <input value={form.block}
                onChange={(e) => setForm({ ...form, block: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. B4" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Dorm No.</label>
              <input value={form.dormNumber}
                onChange={(e) => setForm({ ...form, dormNumber: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. 214" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Year (Batch)</label>
              <select value={form.batch}
                onChange={(e) => setForm({ ...form, batch: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">Not set</option>
                {BATCH_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Section</label>
              <select value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">Not set</option>
                {SECTION_OPTIONS.map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
              </select>
            </div>
          </div>
          {isLocked ? (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
              <div className="w-full border border-gray-200 bg-gray-50 rounded-lg px-3 py-2 text-sm text-gray-600">
                {lockedDeptName ?? "Your department"}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">School *</label>
                <select required value={form.school}
                  onChange={(e) => handleSchoolChange(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="">Select school…</option>
                  {schools.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department *</label>
                <select required value={form.department}
                  onChange={(e) => handleDeptChange(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="">Select dept…</option>
                  {filteredDepts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              </div>
            </div>
          )}
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-60">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </Modal>

      <ImportStudentsModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        lockedDeptId={lockedDeptId}
        lockedDeptName={lockedDeptName}
        onImported={() => {
          fetch("/api/students/counts").then((r) => r.ok && r.json()).then((d) => d && setDeptCounts(d));
          refreshStudents();
        }}
      />
    </div>
  );
}
