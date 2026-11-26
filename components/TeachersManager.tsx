"use client";
import { useEffect, useState } from "react";
import Modal from "@/components/Modal";
import toast from "react-hot-toast";

interface School { _id: string; name: string; }
interface Department { _id: string; name: string; school?: School; }
interface Teacher { _id: string; name: string; email: string; role: string; school?: School; department?: { _id: string; name: string } | null; }

function ActionBtns({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return <div className="flex gap-3"><button onClick={onEdit} className="text-indigo-600 hover:text-indigo-800 font-medium text-sm">Edit</button><button onClick={onDelete} className="text-red-500 hover:text-red-700 font-medium text-sm">Delete</button></div>;
}

export default function TeachersManager({
  lockedDeptId,
  lockedDeptName,
}: {
  lockedDeptId?: string;
  lockedDeptName?: string;
}) {
  const isLocked = Boolean(lockedDeptId);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", school: "", role: "teacher", department: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const fetches: Promise<Response>[] = [fetch("/api/teachers")];
      if (!isLocked) fetches.push(fetch("/api/schools"));
      if (!isLocked) fetches.push(fetch("/api/departments"));
      const responses = await Promise.all(fetches);
      if (responses[0].ok) setTeachers(await responses[0].json());
      if (!isLocked) {
        if (responses[1].ok) setSchools(await responses[1].json());
        if (responses[2].ok) setDepartments(await responses[2].json());
      }
    } catch (err) { console.error(err); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  function openAdd() { setEditing(null); setForm({ name: "", email: "", password: "", school: "", role: "teacher", department: "" }); setError(""); setModalOpen(true); }
  function openEdit(t: Teacher) { setEditing(t); setForm({ name: t.name, email: t.email, password: "", school: isLocked ? "" : (t.school?._id ?? ""), role: t.role === "head" ? "head" : "teacher", department: isLocked ? "" : (t.department?._id ?? "") }); setError(""); setModalOpen(true); }
  async function handleSave(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError("");
    const url = editing ? `/api/teachers/${editing._id}` : "/api/teachers";
    const body = isLocked
      // A department head only manages plain teachers of their department
      ? (editing ? { name: form.name, email: form.email } : { name: form.name, email: form.email, password: form.password })
      : (
          editing
            ? { name: form.name, email: form.email, school: form.school, role: form.role, department: form.role === "head" ? form.department : null }
            : { name: form.name, email: form.email, password: form.password, school: form.school, role: form.role, department: form.role === "head" ? form.department : null }
        );
    const res = await fetch(url, { method: editing ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setSaving(false);
    if (!res.ok) { const d = await res.json(); setError(d.error ?? "Failed"); toast.error(d.error ?? "Failed"); return; }
    toast.success(editing ? "Updated" : "Created"); setModalOpen(false); load();
  }
  async function handleDelete(id: string) {
    if (!confirm("Delete this account?")) return;
    const res = await fetch(`/api/teachers/${id}`, { method: "DELETE" });
    res.ok ? (toast.success("Deleted"), load()) : toast.error("Failed to delete");
  }

  // Departments filtered by the selected school in the form
  const formDepts = form.school
    ? departments.filter((d) => d.school?._id === form.school)
    : departments;

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div><h1 className="text-2xl font-bold text-gray-900">Teachers & Department Heads</h1><p className="text-sm text-gray-500">Manage teacher and department head accounts</p></div>
        <button onClick={openAdd} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center gap-2 w-full sm:w-auto justify-center">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>Add Teacher
        </button>
      </div>

      {loading ? <div className="text-center py-16 text-gray-400">Loading…</div>
        : teachers.length === 0 ? <div className="text-center py-16 text-gray-400">No teachers yet.</div>
        : <>
          <div className="hidden md:block bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100"><tr>
                <th className="text-left px-6 py-3 font-medium text-gray-600">#</th>
                <th className="text-left px-6 py-3 font-medium text-gray-600">Name</th>
                <th className="text-left px-6 py-3 font-medium text-gray-600">Email</th>
                <th className="text-left px-6 py-3 font-medium text-gray-600">Role</th>
                <th className="text-left px-6 py-3 font-medium text-gray-600">School</th>
                <th className="text-right px-6 py-3 font-medium text-gray-600">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {teachers.map((t, i) => (
                  <tr key={t._id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 text-gray-400">{i + 1}</td>
                    <td className="px-6 py-3 font-medium text-gray-900">{t.name}</td>
                    <td className="px-6 py-3 text-gray-500">{t.email}</td>
                    <td className="px-6 py-3">
                      {t.role === "head" ? (
                        <span className="bg-purple-50 text-purple-600 text-xs font-medium px-2 py-0.5 rounded">
                          Head{t.department ? ` · ${t.department.name}` : " · no dept"}
                        </span>
                      ) : (
                        <span className="bg-blue-50 text-blue-600 text-xs font-medium px-2 py-0.5 rounded">Teacher</span>
                      )}
                    </td>
                    <td className="px-6 py-3 text-gray-500">{t.school?.name ?? <span className="text-orange-400 text-xs">No school</span>}</td>
                    <td className="px-6 py-3 text-right"><ActionBtns onEdit={() => openEdit(t)} onDelete={() => handleDelete(t._id)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden space-y-3">
            {teachers.map((t) => (
              <div key={t._id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900">{t.name}</p>
                    <p className="text-sm text-gray-500 mt-0.5">{t.email}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {t.role === "head"
                        ? <span className="text-purple-600 font-medium">Department Head{t.department ? ` · ${t.department.name}` : ""}</span>
                        : "Teacher"}
                      {t.school?.name ? ` · ${t.school.name}` : ""}
                    </p>
                  </div>
                  <ActionBtns onEdit={() => openEdit(t)} onDelete={() => handleDelete(t._id)} />
                </div>
              </div>
            ))}
          </div>
        </>}

      <Modal open={modalOpen} title={editing ? "Edit Account" : "Add Teacher / Head"} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="Dr. Jane Smith" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="teacher@school.com" /></div>
          {!editing && <div><label className="block text-sm font-medium text-gray-700 mb-1">Password *</label>
            <input required type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="••••••••" minLength={6} /></div>}
          {isLocked ? (
            <p className="text-xs text-purple-600 bg-purple-50 rounded-lg px-3 py-2">
              New teachers are created inside <strong>{lockedDeptName ?? "your department"}</strong> automatically. Once they have a course in this department you can assign it on the Courses page.
            </p>
          ) : (
            <>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">School *</label>
                <select required value={form.school} onChange={(e) => setForm({ ...form, school: e.target.value, department: "" })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="">Select school…</option>
                  {schools.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select></div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Role *</label>
                  <select required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <option value="teacher">Teacher</option>
                    <option value="head">Department Head</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Department {form.role === "head" ? "*" : <span className="text-gray-400 font-normal">(heads only)</span>}
                  </label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    required={form.role === "head"}
                    disabled={form.role !== "head"}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-50 disabled:text-gray-400"
                  >
                    <option value="">Select dept…</option>
                    {formDepts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                  </select>
                </div>
              </div>
              {form.role === "head" && (
                <p className="text-xs text-purple-600 bg-purple-50 rounded-lg px-3 py-2">
                  Department heads see the Head dashboard: students, teachers, courses, sections, and attendance statistics for their department only.
                </p>
              )}
            </>
          )}
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-60">{saving ? "Saving…" : "Save"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
