import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { getHeadData } from "@/lib/headData";

export default async function HeadCoursesPage() {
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
        <h1 className="text-2xl font-bold text-gray-900">Courses</h1>
        <p className="text-sm text-gray-500 mt-1">
          {data.departmentName} · {data.totalCourses} courses in the active semester
        </p>
      </div>

      {data.courseStats.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400">
          No courses in this department for the active semester.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.courseStats.map((c) => (
            <div key={c.courseId} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
              <div className="flex items-start justify-between mb-2">
                <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-2 py-1 rounded">{c.code}</span>
                <span className={`text-xs font-semibold ${
                  c.pct >= 75 ? "text-green-600" : c.pct >= 50 ? "text-yellow-600" : "text-red-600"
                }`}>
                  {c.markedDays > 0 ? `${c.pct}%` : "no records"}
                </span>
              </div>
              <h3 className="font-semibold text-gray-900 mb-1">{c.name}</h3>
              <p className="text-sm text-gray-500 mb-3">👨‍🏫 {c.teacherName}</p>
              <div className="flex flex-wrap gap-1 mb-3">
                {c.schedule.map((s, i) => (
                  <span key={i} className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-50 rounded px-2 py-1">
                    📅 {s.day} {s.time}
                  </span>
                ))}
              </div>
              <div className="flex gap-4 text-xs text-gray-500 border-t border-gray-100 pt-3">
                <span><strong className="text-gray-700">{c.enrolled}</strong> enrolled</span>
                <span><strong className="text-green-600">{c.present}</strong> present</span>
                <span><strong className="text-red-500">{c.absent}</strong> absent</span>
                <span><strong className="text-gray-700">{c.markedDays}</strong> days</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
