import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Attendance from "@/models/Attendance";
import Course from "@/models/Course";
import Semester from "@/models/Semester";
import Student from "@/models/Student";
import "@/models/Department";
import mongoose from "mongoose";
import { getServerToday } from "@/lib/today";

// GET /api/attendance/summary
// Returns today's and month-to-date present/absent/percentage per course
// for the signed-in teacher.
export async function GET(_req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const teacherId = (session.user as { id: string }).id;
  await connectDB();

  const today = getServerToday();
  const todayDateStr = `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`;
  // JS weekday of today in the app timezone (0=Sun..6=Sat)
  const weekdayToday = new Date(Date.UTC(today.year, today.month - 1, today.day)).getUTCDay();
  const weekdayName = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][weekdayToday];

  // Teacher's courses (same filter as /api/courses/mine)
  const activeSemester = await Semester.findOne({ isActive: true }).lean();
  const courseFilter: Record<string, unknown> = {
    teacher: new mongoose.Types.ObjectId(teacherId),
  };
  if (activeSemester) courseFilter.semester = activeSemester._id;

  const courses = await Course.find(courseFilter)
    .populate("department", "name")
    .lean();

  const courseIds = courses.map((c) => c._id as mongoose.Types.ObjectId);

  // Enrolled student count per course — every student of the course's
  // department attends it (department-wide enrollment)
  const enrolledCounts: Record<string, number> = {};
  for (const c of courses) {
    const cDept = (c as unknown as { department?: { _id?: string } | string }).department;
    const deptId = typeof cDept === "string" ? cDept : cDept?._id;
    enrolledCounts[String(c._id)] = deptId
      ? await Student.countDocuments({ department: new mongoose.Types.ObjectId(String(deptId)) })
      : 0;
  }

  // All attendance records for this teacher's courses, current month
  const monthRecords = courseIds.length
    ? await Attendance.find({
        course: { $in: courseIds },
        month: today.month,
        year: today.year,
      }).populate("student", "_id").lean()
    : [];

  // Ignore records for deleted students
  const valid = monthRecords.filter((r) => r.student !== null);

  type CourseStat = {
    courseId: string;
    code: string;
    name: string;
    department: string;
    enrolled: number;
    todayPresent: number;
    todayAbsent: number;
    todayMarked: boolean;
    todayMeetsToday: boolean;
    monthPresent: number;
    monthAbsent: number;
    monthMarkedDays: number;
  };

  const stats: CourseStat[] = courses.map((c) => {
    const id = String(c._id);
    const recs = valid.filter((r) => String((r.course as unknown as { _id: string })._id ?? r.course) === id);

    const todays = recs.filter((r) => r.date === todayDateStr);
    const todayPresent = todays.filter((r) => r.present).length;
    const todayAbsent = todays.filter((r) => !r.present).length;
    const enrolled = enrolledCounts[id];

    // Courses that meet today (schedule weekday), or that already have records
    const meetsToday = (c.schedule ?? []).some(
      (s) => s.day?.toLowerCase() === weekdayName
    );

    const markedDates = new Set(recs.map((r) => r.date));

    return {
      courseId: id,
      code: c.code,
      name: c.name,
      department: (c as unknown as { department?: { name?: string } }).department?.name ?? "",
      enrolled,
      todayPresent,
      todayAbsent,
      todayMarked: todays.length > 0,
      todayMeetsToday: meetsToday,
      monthPresent: recs.filter((r) => r.present).length,
      monthAbsent: recs.filter((r) => !r.present).length,
      monthMarkedDays: markedDates.size,
    };
  });

  // Overall totals across all courses
  const todayStats = stats.filter((s) => s.todayMarked || s.todayMeetsToday);
  const overallToday = {
    present: todayStats.reduce((sum, s) => sum + s.todayPresent, 0),
    absent: todayStats.reduce((sum, s) => sum + s.todayAbsent, 0),
    marked: todayStats.some((s) => s.todayMarked),
    pct: 0,
  };
  const todayTotal = overallToday.present + overallToday.absent;
  overallToday.pct = todayTotal > 0 ? Math.round((overallToday.present / todayTotal) * 100) : 0;

  const overallMonth = {
    present: stats.reduce((sum, s) => sum + s.monthPresent, 0),
    absent: stats.reduce((sum, s) => sum + s.monthAbsent, 0),
    markedDays: Math.max(...stats.map((s) => s.monthMarkedDays), 0),
    pct: 0,
  };
  const monthTotal = overallMonth.present + overallMonth.absent;
  overallMonth.pct = monthTotal > 0 ? Math.round((overallMonth.present / monthTotal) * 100) : 0;

  return NextResponse.json(
    JSON.parse(
      JSON.stringify({
        today: {
          date: todayDateStr,
          overall: overallToday,
          courses: todayStats,
        },
        month: {
          month: today.month,
          year: today.year,
          overall: overallMonth,
          courses: stats,
        },
      })
    )
  );
}
