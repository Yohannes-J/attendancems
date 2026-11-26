import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Student from "@/models/Student";
import Semester from "@/models/Semester";
import Course from "@/models/Course";
import "@/models/School";
import "@/models/Department";
import mongoose from "mongoose";
import { getWriterRole, getDepartmentSchool } from "@/lib/roleGuard";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { searchParams } = new URL(req.url);
  const deptId = searchParams.get("department");
  const courseId = searchParams.get("course");
  const batch = searchParams.get("batch");
  const section = searchParams.get("section");

  const filter: Record<string, unknown> = {};

  // A department head always sees only their own department's students
  const writer = await getWriterRole();
  if (writer.ok && writer.role === "head") {
    filter.department = writer.deptId;
  } else if (deptId) {
    filter.department = new mongoose.Types.ObjectId(deptId);
  }

  if (courseId) {
    // Resolve the course's department: every student of that department
    // attends its courses. Relying only on the stored enrolledCourses list
    // misses students added before the course existed.
    const course = await Course.findById(courseId).select("department").lean();
    const courseDept = course ? String(course.department) : null;

    if (courseDept && (!filter.department || String(filter.department) === courseDept)) {
      filter.department = new mongoose.Types.ObjectId(courseDept);
    } else if (!courseDept) {
      // Unknown course — fall back to the stored enrollment list
      filter.enrolledCourses = { $elemMatch: { $eq: new mongoose.Types.ObjectId(courseId) } };
    }
    // else: the course belongs to a different department than the caller's
    // scope — keep the caller's own department filter (head scoping).
  }

  if (batch) filter.batch = batch;
  if (section) filter.section = section;

  const students = await Student.find(filter)
    .populate("school", "name")
    .populate("department", "name")
    .populate("enrolledCourses", "name code")
    .sort({ name: 1 })
    .lean();

  return NextResponse.json(JSON.parse(JSON.stringify(students)));
}

export async function POST(req: NextRequest) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }

  await connectDB();
  const body = await req.json();

  // A head can only register students in their own department
  let schoolId = body.school;
  if (writer.role === "head") {
    body.department = String(writer.deptId);
    const school = await getDepartmentSchool(writer.deptId);
    if (school) schoolId = school;
  }

  // Validate the required fields BEFORE touching the database so we
  // return a readable JSON error instead of a raw 500
  if (!body.name || !body.studentId) {
    return NextResponse.json(
      { error: "Name and Student ID are required" },
      { status: 400 }
    );
  }
  if (!body.department) {
    return NextResponse.json(
      { error: "Department is required — select a department first" },
      { status: 400 }
    );
  }
  // School is required by the schema; derive it from the department when missing
  if (!schoolId) {
    const school = await getDepartmentSchool(
      new mongoose.Types.ObjectId(String(body.department))
    );
    schoolId = school ?? undefined;
  }
  if (!schoolId) {
    return NextResponse.json(
      { error: "School is required — the selected department has no school set" },
      { status: 400 }
    );
  }

  try {
    const existing = await Student.findOne({
      $or: [{ studentId: body.studentId }, ...(body.email ? [{ email: body.email }] : [])],
    });
    if (existing) {
      return NextResponse.json(
        { error: "Student ID or email already exists" },
        { status: 400 }
      );
    }

    // Auto-assign courses from the active semester for this department
    let enrolledCourses: mongoose.Types.ObjectId[] = [];
    if (body.department) {
      const activeSemester = await Semester.findOne({ isActive: true });
      if (activeSemester) {
        const deptCourses = await Course.find({
          department: new mongoose.Types.ObjectId(body.department),
          semester: activeSemester._id,
        }).select("_id");
        enrolledCourses = deptCourses.map((c) => c._id as mongoose.Types.ObjectId);
      } else {
        // No active semester — assign all courses of this department regardless
        const deptCourses = await Course.find({
          department: new mongoose.Types.ObjectId(body.department),
        }).select("_id");
        enrolledCourses = deptCourses.map((c) => c._id as mongoose.Types.ObjectId);
      }
    }

    const student = await Student.create({
      name: body.name,
      studentId: body.studentId,
      // Email is optional — leave the field unset when not provided
      email: body.email || undefined,
      phone: body.phone || undefined,
      block: body.block || undefined,
      dormNumber: body.dormNumber || undefined,
      batch: body.batch || undefined,
      section: (body.section || undefined) as string | undefined,
      school: schoolId,
      department: body.department,
      enrolledCourses,
    });

    return NextResponse.json(student, { status: 201 });
  } catch (err: unknown) {
    const e = err as { code?: number; message?: string };
    if (e?.code === 11000) {
      return NextResponse.json(
        { error: "Student ID or email already exists" },
        { status: 400 }
      );
    }
    console.error("Create student failed:", err);
    return NextResponse.json(
      { error: e?.message ? `Failed to create student: ${e.message}` : "Failed to create student" },
      { status: 500 }
    );
  }
}
