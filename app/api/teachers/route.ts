import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Course from "@/models/Course";
import "@/models/School"; // ensure School model is registered for populate
import "@/models/Department"; // ensure Department model is registered for populate
import mongoose from "mongoose";
import { getWriterRole, getDepartmentSchool } from "@/lib/roleGuard";

/** Teachers who teach at least one course in the given department,
 *  or whose profile is linked to that department */
async function teacherIdsOfDept(deptId: mongoose.Types.ObjectId) {
  const courses = await Course.find({ department: deptId }).select("teacher").lean();
  const ids = new Set<string>();
  for (const c of courses) {
    if (c.teacher) ids.add(String(c.teacher));
  }
  const linked = await User.find({ role: "teacher", department: deptId })
    .select("_id")
    .lean();
  for (const u of linked) ids.add(String(u._id));
  return Array.from(ids);
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { searchParams } = new URL(req.url);
  const deptParam = searchParams.get("department");

  const writer = await getWriterRole();

  // A head only sees teachers of their own department's courses
  if (writer.ok && writer.role === "head") {
    const ids = await teacherIdsOfDept(writer.deptId);
    const teachers = ids.length
      ? await User.find({ _id: { $in: ids.map((i) => new mongoose.Types.ObjectId(i)) } })
          .select("-password")
          .populate({ path: "school", select: "name", strictPopulate: false })
          .populate({ path: "department", select: "name", strictPopulate: false })
          .sort({ name: 1 })
          .lean()
      : [];
    return NextResponse.json(JSON.parse(JSON.stringify(teachers)));
  }

  // Otherwise: list by optional department filter (teachers teaching its courses)
  if (deptParam) {
    const ids = await teacherIdsOfDept(new mongoose.Types.ObjectId(deptParam));
    const teachers = ids.length
      ? await User.find({ _id: { $in: ids.map((i) => new mongoose.Types.ObjectId(i)) } })
          .select("-password")
          .populate({ path: "school", select: "name", strictPopulate: false })
          .populate({ path: "department", select: "name", strictPopulate: false })
          .sort({ name: 1 })
          .lean()
      : [];
    return NextResponse.json(JSON.parse(JSON.stringify(teachers)));
  }

  const teachers = await User.find({ role: { $in: ["teacher", "head"] } })
    .select("-password")
    .populate({ path: "school", select: "name", strictPopulate: false })
    .populate({ path: "department", select: "name", strictPopulate: false })
    .sort({ name: 1 })
    .lean();
  return NextResponse.json(JSON.parse(JSON.stringify(teachers)));
}

export async function POST(req: NextRequest) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }

  await connectDB();
  const body = await req.json();

  const role: "admin" | "teacher" | "head" = writer.role === "head" ? "teacher" : body.role === "head" ? "head" : "teacher";
  let department: mongoose.Types.ObjectId | null = null;
  let school = body.school || null;

  if (writer.role === "head") {
    // A head creates plain teachers; school and department come from their dept
    const deptSchool = await getDepartmentSchool(writer.deptId);
    if (deptSchool) school = deptSchool;
    department = writer.deptId;
  } else if (body.role === "head") {
    if (!body.department) {
      return NextResponse.json(
        { error: "Department is required for a department head" },
        { status: 400 }
      );
    }
    department = new mongoose.Types.ObjectId(String(body.department));
  }

  const existing = await User.findOne({ email: body.email });
  if (existing) {
    return NextResponse.json({ error: "Email already in use" }, { status: 400 });
  }

  const teacher = await User.create({
    name: body.name,
    email: body.email,
    password: body.password,
    role,
    school: school ?? undefined,
    department: department ?? undefined,
  });

  return NextResponse.json(
    {
      _id: teacher._id,
      name: teacher.name,
      email: teacher.email,
      role: teacher.role,
      school: teacher.school,
      department: teacher.department,
    },
    { status: 201 }
  );
}
