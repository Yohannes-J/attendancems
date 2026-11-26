"use client";

import { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";

interface Department { _id: string; name: string; school?: { name: string }; }
interface Semester { _id: string; name: string; academicYear: string; isActive: boolean; }
interface Course {
  _id: string; name: string; code: string;
  teacher?: { name: string } | null;
  semester?: { _id: string; name: string; isActive: boolean } | null;
}
interface GroupInfo { count: number; courseIds: string[]; }

const BATCH_OPTIONS = ["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year"];
const SECTION_OPTIONS = ["1", "2", "3", "4", "5", "6", "7", "8"];

export default function AssignCoursesManager({
  lockedDeptId,
  lockedDeptName,
}: {
  lockedDeptId?: string;
  lockedDeptName?: string;
}) {
  const isLocked = Boolean(lockedDeptId);

  // Lookup data
  const [departments, setDepartments] = useState<Department[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter state
  const [department, setDepartment] = useState(lockedDeptId ?? "");
  const [batch, setBatch] = useState("");
  const [section, setSection] = useState("");
  const [semFilter, setSemFilter] = useState("");

  // Current assignment state
  const [groupInfo, setGroupInfo] = useState<GroupInfo | null>(null);
  const [groupLoading, setGroupLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  // ── Load lookup data ────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    const fetches = isLocked
      ? [
          fetch(`/api/courses?department=${lockedDeptId}`),
          fetch("/api/semesters"),
        ]
      : [
          fetch("/api/departments"),
          fetch("/api/courses"),
          fetch("/api/semesters"),
        ];

    Promise.all(fetches).then((responses) => {
      if (isLocked) {
        if (responses[0].ok) responses[0].json().then(setCourses);
        if (responses[1].ok) responses[1].json().then((d: Semester[]) => {
          setSemesters(d);
          const active = d.find((s) => s.isActive);
          if (active) setSemFilter(active._id);
        });
      } else {
        if (responses[0].ok) responses[0].json().then(setDepartments);
        if (responses[1].ok) responses[1].json().then(setCourses);
        if (responses[2].ok) responses[2].json().then((d: Semester[]) => {
          setSemesters(d);
          const active = d.find((s) => s.isActive);
          if (active) setSemFilter(active._id);
        });
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [isLocked, lockedDeptId]);

  // Reload courses when department changes (admin only)
  useEffect(() => {
    if (isLocked || !department) return;
    fetch(`/api/courses?department=${department}`)
      .then((r) => r.ok ? r.json() : [])
      .then(setCourses);
  }, [department, isLocked]);

  // ── Load current enrollment for the selected group ───────────────
  const loadGroup = useCallback(async () => {
    const dept = department || lockedDeptId;
    if (!dept || (!batch && !section)) {
      setGroupInfo(null);
      setSelected(new Set());
      return;
    }
    setGroupLoading(true);
    const params = new URLSearchParams({ department: dept });
    if (batch) params.set("batch", batch);
    if (section) params.set("section", section);

    const res = await fetch(`/api/students?${params}`);
    const students: { _id: string; enrolledCourses: { _id: string }[] }[] = res.ok
      ? await res.json()
      : [];

    // Find the intersection of enrolled courses across ALL students in the group
    // (courses every student has)
    if (students.length === 0) {
      setGroupInfo({ count: 0, courseIds: [] });
      setSelected(new Set());
      setGroupLoading(false);
      return;
    }

    const sets = students.map(
      (s) => new Set((s.enrolledCourses ?? []).map((c) => c._id))
    );
    const intersection = [...sets[0]].filter((id) => sets.every((s) => s.has(id)));
    setGroupInfo({ count: students.length, courseIds: intersection });
    setSelected(new Set(intersection));
    setGroupLoading(false);
  }, [department, lockedDeptId, batch, section]);

  useEffect(() => { loadGroup(); }, [loadGroup]);

  // ── Filtered course list ─────────────────────────────────────────
  const visibleCourses = semFilter
    ? courses.filter((c) => c.semester?._id === semFilter)
    : courses;

  // ── Toggle select ────────────────────────────────────────────────
  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  function selectAll() { setSelected(new Set(visibleCourses.map((c) => c._id))); }
  function clearAll() { setSelected(new Set()); }

  // ── Save ─────────────────────────────────────────────────────────
  async function save() {
    const dept = department || lockedDeptId;
    if (!dept) { toast.error("Select a department first"); return; }
    if (!batch && !section) { toast.error("Select at least a Year or Section"); return; }
    setSaving(true);

    const res = await fetch("/api/courses/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        department: dept,
        batch: batch || undefined,
        section: section || undefined,
        courseIds: [...selected],
        mode: "set",
      }),
    });

    setSaving(false);

    if (!res.ok) {
      let msg = "Failed to assign";
      try { const d = await res.json(); if (d?.error) msg = d.error; } catch { /* empty */ }
      toast.error(msg);
      return;
    }

    const result = await res.json();
    toast.success(
      `Assigned ${selected.size} course${selected.size !== 1 ? "s" : ""} to ${result.updated} student${result.updated !== 1 ? "s" : ""}`
    );
    loadGroup();
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-400 animate-pulse">Loading…</div>;
  }

  const deptName = lockedDeptName
    ?? departments.find((d) => d._id === department)?.name
    ?? "";

  const hasGroup = Boolean((batch || section) && (department || lockedDeptId));

  return (
    <div className="p-4 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Assign Courses</h1>
        <p className="text-sm text-gray-500 mt-1">
          Choose a year and/or section then pick the courses for that group.
        </p>
      </div>

      {/* ── Group selector ── */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">1. Select the student group</h2>
        <div className="flex flex-wrap gap-3">
          {!isLocked && (
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Department *</label>
              <select
                value={department}
                onChange={(e) => { setDepartment(e.target.value); setBatch(""); setSection(""); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Select department…</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name} {d.school ? `· ${d.school.name}` : ""}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Year (batch)</label>
            <select
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All years</option>
              {BATCH_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Section</label>
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All sections</option>
              {SECTION_OPTIONS.map((s) => <option key={s} value={s}>Section {s}</option>)}
            </select>
          </div>
        </div>

        {/* Group summary */}
        {hasGroup && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {groupLoading ? (
              <span className="text-xs text-gray-400 animate-pulse">Checking group…</span>
            ) : groupInfo ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-3 py-1 rounded-full">
                  {deptName}{batch ? ` · ${batch}` : ""}{section ? ` · Sec ${section}` : ""}
                </span>
                <span className="text-xs text-gray-500">
                  {groupInfo.count} student{groupInfo.count !== 1 ? "s" : ""} in this group
                </span>
                {groupInfo.count > 0 && groupInfo.courseIds.length > 0 && (
                  <span className="text-xs text-gray-400">
                    · currently enrolled in {groupInfo.courseIds.length} course{groupInfo.courseIds.length !== 1 ? "s" : ""}
                  </span>
                )}
                {groupInfo.count === 0 && (
                  <span className="text-xs text-orange-500">No students match this filter.</span>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* ── Course picker ── */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold text-gray-700">2. Pick courses to assign</h2>
          <div className="flex items-center gap-2 flex-wrap">
            {semesters.length > 0 && (
              <select
                value={semFilter}
                onChange={(e) => setSemFilter(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All semesters</option>
                {semesters.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} {s.academicYear}{s.isActive ? " ✓" : ""}
                  </option>
                ))}
              </select>
            )}
            <button onClick={selectAll} className="text-xs text-indigo-600 hover:text-indigo-800 font-medium">
              Select all
            </button>
            <span className="text-gray-300 text-xs">|</span>
            <button onClick={clearAll} className="text-xs text-gray-500 hover:text-gray-700 font-medium">
              Clear
            </button>
            <span className="text-xs text-gray-400 ml-1">
              {selected.size} selected
            </span>
          </div>
        </div>

        {visibleCourses.length === 0 ? (
          <p className="text-sm text-gray-400 py-8 text-center">
            {courses.length === 0
              ? "No courses in this department yet."
              : "No courses for the selected semester."}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
            {visibleCourses.map((c) => {
              const checked = selected.has(c._id);
              return (
                <label
                  key={c._id}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    checked
                      ? "border-indigo-400 bg-indigo-50"
                      : "border-gray-200 hover:border-indigo-300 hover:bg-gray-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(c._id)}
                    className="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="bg-indigo-100 text-indigo-700 text-xs font-semibold px-1.5 py-0.5 rounded">
                        {c.code}
                      </span>
                      {c.semester?.isActive && (
                        <span className="bg-green-100 text-green-700 text-xs px-1.5 py-0.5 rounded">Active</span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-gray-800 mt-0.5 leading-tight">{c.name}</p>
                    {c.teacher && (
                      <p className="text-xs text-gray-400 mt-0.5">👨‍🏫 {c.teacher.name}</p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}

        {/* Save button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-100">
          <p className="text-xs text-gray-500">
            This will <strong>replace</strong> the course list of every student in the selected group.
          </p>
          <button
            onClick={save}
            disabled={saving || !hasGroup || (groupInfo?.count ?? 0) === 0}
            className="px-6 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {saving ? "Saving…" : `Assign to ${groupInfo?.count ?? "…"} students`}
          </button>
        </div>
      </div>
    </div>
  );
}
