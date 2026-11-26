import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Attendance from "@/models/Attendance";
import mongoose from "mongoose";
import "@/models/Student"; // ensure Student registered for populate
import { diffInDaysFromToday } from "@/lib/today";

// GET /api/attendance?course=xxx&month=10&year=2025
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("course");
  const month = searchParams.get("month");
  const year = searchParams.get("year");

  if (!courseId || !month || !year) {
    return NextResponse.json({ error: "course, month, year required" }, { status: 400 });
  }

  const records = await Attendance.find({
    course: courseId,
    month: Number(month),
    year: Number(year),
  }).populate("student", "name studentId").lean();

  // Filter out records where student was deleted (populate returns null)
  const valid = records.filter((r) => r.student !== null);

  return NextResponse.json(JSON.parse(JSON.stringify(valid)));
}

// POST /api/attendance — bulk upsert
// body: { records: [{ student, course, date, month, year, day, present }] }
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await req.json();
  const userId = new mongoose.Types.ObjectId((session.user as { id: string }).id);

  // Enforce the edit window on the SERVER (today or yesterday, in the
  // institution's timezone) so a wrong device clock can never write
  // future or stale dates.
  const valid = (body.records as { year: number; month: number; day: number }[]).filter(
    (r) => {
      const diff = diffInDaysFromToday({ year: r.year, month: r.month, day: r.day });
      return diff >= 0 && diff <= 1;
    }
  );

  if (valid.length === 0) {
    return NextResponse.json(
      { error: "No records within the editable window (today or yesterday)" },
      { status: 400 }
    );
  }

  const ops = (valid as {
      student: string;
      course: string;
      date: string;
      month: number;
      year: number;
      day: number;
      present: boolean;
    }[]).map((r) => ({
    updateOne: {
      filter: {
        student: new mongoose.Types.ObjectId(r.student),
        course: new mongoose.Types.ObjectId(r.course),
        date: r.date,
      },
      update: {
        $set: {
          present: r.present,
          month: r.month,
          year: r.year,
          day: r.day,
          markedBy: userId,
        },
      },
      upsert: true,
    },
  }));

  await Attendance.bulkWrite(ops);
  return NextResponse.json({ message: "Saved" });
}
