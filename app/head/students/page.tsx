import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { getHeadData } from "@/lib/headData";

export default async function HeadStudentsPage() {
  const session = await auth();
  if (!session) redirect("/login");

  await connectDB();
  const user = (await User.findById((session.user as { id: string }).id)
    .select("department")
    .lean()) as unknown as { department?: string } | null;
  if (!user?.department) redirect("/head");

  const data = await getHeadData(user.department);

  return (
    <div className="p-4 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Students</h1>
        <p className="text-sm text-gray-500 mt-1">
          {data.departmentName} · {data.totalStudents} students
        </p>
      </div>

      {data.studentStats.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400">
          No students registered in this department yet.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">#</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Student</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">ID</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Year</th>
                  <th className="text-left px-5 py-2.5 font-medium text-gray-600">Section</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Present</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Att %</th>
                  <th className="text-center px-5 py-2.5 font-medium text-gray-600">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.studentStats.map((s, i) => (
                  <tr key={s._id} className="hover:bg-gray-50">
                    <td className="px-5 py-2.5 text-gray-400">{i + 1}</td>
                    <td className="px-5 py-2.5 font-medium text-gray-900">{s.name}</td>
                    <td className="px-5 py-2.5 text-gray-500 font-mono text-xs">{s.studentId}</td>
                    <td className="px-5 py-2.5 text-gray-500">{s.batch || "—"}</td>
                    <td className="px-5 py-2.5 text-gray-500">{s.section ? `§${s.section}` : "—"}</td>
                    <td className="px-5 py-2.5 text-center text-gray-600">
                      {s.total > 0 ? (
                        <>{s.present}<span className="text-gray-400">/{s.total}</span></>
                      ) : (
                        <span className="text-gray-400">no records</span>
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-center">
                      {s.total > 0 ? (
                        <span className={`font-semibold text-xs px-1.5 py-0.5 rounded ${
                          s.pct >= 75 ? "bg-green-100 text-green-700"
                          : s.pct >= 50 ? "bg-yellow-100 text-yellow-700"
                          : "bg-red-100 text-red-600"
                        }`}>
                          {s.pct}%
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-center">
                      {s.total === 0 ? (
                        <span className="text-gray-400 text-xs">No attendance yet</span>
                      ) : s.pct < 75 ? (
                        <span className="bg-red-50 text-red-600 text-xs font-medium px-2 py-0.5 rounded">⚠ Low</span>
                      ) : (
                        <span className="bg-green-50 text-green-600 text-xs font-medium px-2 py-0.5 rounded">Good</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
