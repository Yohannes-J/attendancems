import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Student from "@/models/Student";
import Course from "@/models/Course";
import mongoose from "mongoose";
import { getWriterRole } from "@/lib/roleGuard";

/**
 * POST /api/courses/assign
 * Body: { department, batch?, section?, courseIds: string[], mode: "set" | "add" | "remove" }
 *
 * "set"    — replace the enrolled courses of the matched students with courseIds
 * "add"    — add courseIds to their existing list (no duplicates)
 * "remove" — remove courseIds from their existing list
 */
export async function POST(req: NextRequest) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }

  await connectDB();
  const body = await req.json();

  const { courseIds, mode = "set", batch, section } = body as {
    courseIds: string[];
    mode?: "set" | "add" | "remove";
    batch?: string;
    section?: string;
  };

  if (!courseIds || courseIds.length === 0) {
    return NextResponse.json({ error: "No courses selected" }, { status: 400 });
  }

  // Resolve the department
  let deptId: mongoose.Types.ObjectId;
  if (writer.role === "head") {
    deptId = writer.deptId;
  } else {
    if (!body.department) {
      return NextResponse.json({ error: "Department is required" }, { status: 400 });
    }
    deptId = new mongoose.Types.ObjectId(String(body.department));
  }

  // Verify every course belongs to the same department (head-scoping guard)
  const courses = await Course.find({
    _id: { $in: courseIds.map((id) => new mongoose.Types.ObjectId(id)) },
  }).select("department").lean();

  for (const c of courses) {
    if (String(c.department) !== String(deptId)) {
      return NextResponse.json(
        { error: "One or more courses do not belong to your department" },
        { status: 403 }
      );
    }
  }

  // Build the student filter
  const filter: Record<string, unknown> = { department: deptId };
  if (batch) filter.batch = batch;
  if (section) filter.section = section;

  const courseObjectIds = courseIds.map((id) => new mongoose.Types.ObjectId(id));

  let update: Record<string, unknown>;
  if (mode === "add") {
    update = { $addToSet: { enrolledCourses: { $each: courseObjectIds } } };
  } else if (mode === "remove") {
    update = { $pullAll: { enrolledCourses: courseObjectIds } };
  } else {
    // "set" — replace the entire list
    update = { $set: { enrolledCourses: courseObjectIds } };
  }

  const result = await Student.updateMany(filter, update);

  return NextResponse.json({
    updated: result.modifiedCount,
    matched: result.matchedCount,
    mode,
    batch: batch ?? null,
    section: section ?? null,
  });
}
