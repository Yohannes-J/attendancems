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

  if (courseId) filter.enrolledCourses = { $elemMatch: { $eq: new mongoose.Types.ObjectId(courseId) } };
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

  const existing = await Student.findOne({
    $or: [{ studentId: body.studentId }, ...(body.email ? [{ email: body.email }] : [])],
  });
  if (existing) {
    return NextResponse.json({ error: "Student ID or email already exists" }, { status: 400 });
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
    // (an old unique index on email may still exist in the DB, and multiple
    // documents with the SAME stored value would violate it)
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
}
