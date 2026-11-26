import { connectDB } from "@/lib/mongodb";
import Course from "@/models/Course";
import Semester from "@/models/Semester";
import Student from "@/models/Student";
import User from "@/models/User";
import Department from "@/models/Department";
import "@/models/School"; // ensure School is registered for populate
import Attendance from "@/models/Attendance";
import mongoose from "mongoose";
import { getServerToday } from "@/lib/today";

export interface HeadData {
  departmentId: string;
  departmentName: string;
  schoolName: string;
  totalStudents: number;
  totalTeachers: number;
  totalCourses: number;
  sections: string[];
  batches: string[];
  overall: { present: number; absent: number; pct: number; markedDays: number };
  today: { present: number; absent: number; pct: number };
  lowAttendance: {
    _id: string;
    name: string;
    studentId: string;
    batch: string;
    section: string;
    present: number;
    total: number;
    pct: number;
  }[];
  studentStats: {
    _id: string;
    name: string;
    studentId: string;
    batch: string;
    section: string;
    present: number;
    total: number;
    pct: number;
  }[];
  courseStats: {
    courseId: string;
    code: string;
    name: string;
    teacherName: string;
    schedule: { day: string; time: string }[];
    enrolled: number;
    present: number;
    absent: number;
    pct: number;
    markedDays: number;
  }[];
}

/**
 * Everything the Department Head dashboard needs, computed server-side
 * from the head's own department only.
 */
export async function getHeadData(deptId: string | mongoose.Types.ObjectId): Promise<HeadData> {
  await connectDB();

  const deptObjectId = new mongoose.Types.ObjectId(String(deptId));

  // Department + school
  const department = (await Department.findById(deptObjectId)
    .populate("school", "name")
    .lean()) as unknown as { name: string; school?: { name?: string } } | null;

  // Active semester (courses follow it, same rule as everywhere else)
  const activeSemester = await Semester.findOne({ isActive: true }).lean();
  const courseFilter: Record<string, unknown> = { department: deptObjectId };
  if (activeSemester) courseFilter.semester = activeSemester._id;

  const courses = await Course.find(courseFilter)
    .populate("teacher", "name")
    .lean();

  const courseIds = courses.map((c) => c._id as mongoose.Types.ObjectId);

  // Students of this department
  const students = await Student.find({ department: deptObjectId })
    .select("name studentId batch section")
    .lean();

  // Distinct teachers on this department's courses
  const teacherIds = new Set(
    courses
      .map((c) => (c.teacher as unknown as { _id?: string } | null)?._id)
      .filter(Boolean)
      .map((id) => String(id))
  );
  const teacherNames: Record<string, string> = {};
  const teacherList = await User.find({
    _id: { $in: Array.from(teacherIds) },
  }).select("name").lean();
  for (const t of teacherList) teacherNames[String(t._id)] = t.name;

  // All attendance records for this department's courses
  const records = courseIds.length
    ? await Attendance.find({ course: { $in: courseIds } }).lean()
    : [];

  const present = records.filter((r) => r.present).length;
  const absent = records.length - present;
  const markedDays = new Set(records.map((r) => `${r.course}-${r.date}`)).size;
  const overallPct = records.length ? Math.round((present / records.length) * 100) : 0;

  // Today (institution timezone)
  const today = getServerToday();
  const todayDateStr = `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`;
  const todaysRecords = records.filter((r) => r.date === todayDateStr);
  const todayPresent = todaysRecords.filter((r) => r.present).length;
  const todayAbsent = todaysRecords.length - todayPresent;
  const todayPct = todaysRecords.length
    ? Math.round((todayPresent / todaysRecords.length) * 100)
    : 0;

  // Per-student attendance (for the low-attendance list)
  const perStudent: Record<string, { present: number; total: number }> = {};
  for (const r of records) {
    const key = String(r.student);
    if (!perStudent[key]) perStudent[key] = { present: 0, total: 0 };
    perStudent[key].total++;
    if (r.present) perStudent[key].present++;
  }

  const studentStats = students
    .map((s) => {
      const st = perStudent[String(s._id)] ?? { present: 0, total: 0 };
      return {
        _id: String(s._id),
        name: s.name,
        studentId: s.studentId,
        batch: s.batch ?? "",
        section: s.section ?? "",
        present: st.present,
        total: st.total,
        pct: st.total ? Math.round((st.present / st.total) * 100) : 0,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const lowAttendance = studentStats
    .filter((s) => s.total > 0 && s.pct < 75)
    .sort((a, b) => a.pct - b.pct);

  // Sections / batches in this department
  const sections = Array.from(
    new Set(students.map((s) => s.section).filter((x): x is string => Boolean(x)))
  ).sort();
  const batches = Array.from(
    new Set(students.map((s) => s.batch as string).filter(Boolean))
  ).sort();

  // Per-course stats
  const courseStats = await Promise.all(
    courses.map(async (c) => {
      const id = String(c._id);
      const recs = records.filter((r) => String(r.course) === id);
      const cPresent = recs.filter((r) => r.present).length;
      const enrolled = await Student.countDocuments({
        department: deptObjectId,
        enrolledCourses: { $elemMatch: { $eq: c._id } },
      });
      const teacher = c.teacher as unknown as { name?: string; _id?: string } | null;
      return {
        courseId: id,
        code: c.code,
        name: c.name,
        teacherName: teacher?.name ?? "Unassigned",
        schedule: (c.schedule ?? []) as { day: string; time: string }[],
        enrolled,
        present: cPresent,
        absent: recs.length - cPresent,
        pct: recs.length ? Math.round((cPresent / recs.length) * 100) : 0,
        markedDays: new Set(recs.map((r) => r.date)).size,
      };
    })
  );

  return {
    departmentId: String(deptObjectId),
    departmentName: department?.name ?? "",
    schoolName: department?.school?.name ?? "",
    totalStudents: students.length,
    totalTeachers: teacherIds.size,
    totalCourses: courses.length,
    sections,
    batches,
    overall: { present, absent, pct: overallPct, markedDays },
    today: { present: todayPresent, absent: todayAbsent, pct: todayPct },
    lowAttendance,
    studentStats,
    courseStats,
  };
}
