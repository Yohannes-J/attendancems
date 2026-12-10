import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { getHeadData } from "@/lib/headData";
import HelpButton from "@/components/HelpButton";

function pctColor(pct: number) {
  return pct >= 75 ? "bg-green-500" : pct >= 50 ? "bg-yellow-400" : "bg-red-400";
}
function pctTextColor(pct: number) {
  return pct >= 75 ? "text-green-600" : pct >= 50 ? "text-yellow-600" : "text-red-600";
}

export default async function HeadDashboard() {
  const session = await auth();
  if (!session) redirect("/login");

  await connectDB();
  const user = (await User.findById((session.user as { id: string }).id)
    .select("department")
    .lean()) as unknown as { department?: string } | null;
  if (!user?.department) redirect("/head");

  const data = await getHeadData(user.department);

  const cards = [
    { label: "Students", value: data.totalStudents, icon: "👨‍🎓", color: "bg-pink-500" },
    { label: "Teachers", value: data.totalTeachers, icon: "👨‍🏫", color: "bg-orange-500" },
    { label: "Courses", value: data.totalCourses, icon: "📚", color: "bg-green-500" },
    { label: "Sections", value: data.sections.length, icon: "🏷️", color: "bg-purple-500" },
  ];

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Department Head Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">
            {data.departmentName}
            {data.schoolName && ` · ${data.schoolName}`}
          </p>
        </div>
        <HelpButton role="head" />
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <div className={`w-10 h-10 ${c.color} rounded-lg flex items-center justify-center text-xl mb-3`}>
              {c.icon}
            </div>
            <p className="text-3xl font-bold text-gray-900">{c.value}</p>
            <p className="text-sm text-gray-500 mt-1">{c.label}</p>
          </div>
        ))}
      </div>

      {/* Sections / batches overview */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6">
        <h2 className="text-base font-semibold text-gray-800 mb-3">Years & Sections</h2>
        {data.sections.length === 0 && data.batches.length === 0 ? (
          <p className="text-gray-400 text-sm">No students registered yet.</p>
        ) : (
          <div className="flex flex-wrap gap-4">
            {data.batches.map((b) => (
              <div key={b} className="flex items-center gap-2">
                <span className="bg-blue-50 text-blue-700 text-sm font-semibold px-2.5 py-1 rounded">{b}</span>
                <span className="text-xs text-gray-400">
                  {data.sections.map((s) => `Sec ${s}`).join(" · ") || "no sections"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Attendance overview: today + overall */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">Today&apos;s Attendance</h2>
          {data.today.present + data.today.absent === 0 ? (
            <p className="text-gray-400 text-sm py-6 text-center">No attendance marked in the department today.</p>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-green-50 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-green-600">{data.today.present}</p>
                <p className="text-xs text-green-700 font-medium mt-0.5">Present</p>
              </div>
              <div className="bg-red-50 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-red-500">{data.today.absent}</p>
                <p className="text-xs text-red-600 font-medium mt-0.5">Absent</p>
              </div>
              <div className="bg-indigo-50 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-indigo-600">{data.today.pct}%</p>
                <p className="text-xs text-indigo-700 font-medium mt-0.5">Attendance</p>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">Overall Attendance</h2>
          {data.overall.present + data.overall.absent === 0 ? (
            <p className="text-gray-400 text-sm py-6 text-center">No attendance records yet.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="bg-green-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-green-600">{data.overall.present}</p>
                  <p className="text-xs text-green-700 font-medium mt-0.5">Total Present</p>
                </div>
                <div className="bg-red-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-red-500">{data.overall.absent}</p>
                  <p className="text-xs text-red-600 font-medium mt-0.5">Total Absent</p>
                </div>
                <div className="bg-indigo-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-indigo-600">{data.overall.pct}%</p>
                  <p className="text-xs text-indigo-700 font-medium mt-0.5">Attendance</p>
                </div>
              </div>
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div className={`h-full ${pctColor(data.overall.pct)} rounded-full`} style={{ width: `${data.overall.pct}%` }} />
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {data.overall.markedDays} class-day records across all courses and months
              </p>
            </>
          )}
        </div>
      </div>

      {/* Low attendance */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-800">Low Attendance Students (&lt;75%)</h2>
          <span className="text-xs text-red-500 font-medium">{data.lowAttendance.length} student{data.lowAttendance.length !== 1 ? "s" : ""}</span>
        </div>
        {data.lowAttendance.length === 0 ? (
          <p className="text-gray-400 text-sm py-8 text-center">No students below 75% attendance. 👍</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Student</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">ID</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Year</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Section</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Present</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Att %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.lowAttendance.map((s) => (
                  <tr key={s._id} className="hover:bg-gray-50">
                    <td className="px-5 py-2.5 font-medium text-gray-900">{s.name}</td>
                    <td className="px-5 py-2.5 text-gray-500 font-mono text-xs">{s.studentId}</td>
                    <td className="px-5 py-2.5 text-gray-500">{s.batch || "—"}</td>
                    <td className="px-5 py-2.5 text-gray-500">{s.section ? `Sec ${s.section}` : "—"}</td>
                    <td className="px-5 py-2.5 text-center text-gray-500">
                      {s.present}<span className="text-gray-400">/{s.total}</span>
                    </td>
                    <td className="px-5 py-2.5 text-center">
                      <span className={`font-semibold text-xs px-1.5 py-0.5 rounded ${
                        s.pct >= 50 ? "bg-red-50 text-red-600" : "bg-red-100 text-red-700"
                      }`}>
                        {s.pct}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Per-course overview */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-800">Course Overview</h2>
        </div>
        {data.courseStats.length === 0 ? (
          <p className="text-gray-400 text-sm py-8 text-center">No courses in this department for the active semester.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Course</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Teacher</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Enrolled</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Days Marked</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Att %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.courseStats.map((c) => (
                  <tr key={c.courseId} className="hover:bg-gray-50">
                    <td className="px-5 py-2.5">
                      <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-1.5 py-0.5 rounded mr-2">{c.code}</span>
                      <span className="font-medium text-gray-900">{c.name}</span>
                    </td>
                    <td className="px-5 py-2.5 text-gray-500">{c.teacherName}</td>
                    <td className="px-5 py-2.5 text-center text-gray-600">{c.enrolled}</td>
                    <td className="px-5 py-2.5 text-center text-gray-600">{c.markedDays}</td>
                    <td className="px-5 py-2.5 text-center">
                      <span className={`font-semibold text-xs ${pctTextColor(c.pct)}`}>{c.pct}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
