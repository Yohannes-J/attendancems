import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Course from "@/models/Course";
import "@/models/School"; // ensure School model is registered for populate
import "@/models/Department"; // ensure Department model is registered for populate
import mongoose from "mongoose";
import { getWriterRole } from "@/lib/roleGuard";

/** Can this head manage the given teacher? (teacher of a course in their dept) */
async function headCanManageTeacher(teacherId: string, deptId: mongoose.Types.ObjectId) {
  const courses = await Course.find({ department: deptId }).select("teacher").lean();
  return courses.some((c) => String(c.teacher) === teacherId);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }
  const { id } = await params;
  await connectDB();
  const body = await req.json();

  // Don't allow password update via this route
  const { password: _pw, ...rest } = body;

  if (writer.role === "head") {
    if (!(await headCanManageTeacher(id, writer.deptId))) {
      return NextResponse.json(
        { error: "This teacher has no course in your department" },
        { status: 403 }
      );
    }
    // Heads may only update basic info, never roles or departments
    delete rest.role;
    delete rest.department;
  } else {
    if (rest.role === "head" && !rest.department) {
      return NextResponse.json(
        { error: "Department is required for a department head" },
        { status: 400 }
      );
    }
    if (rest.role !== "head") delete rest.department;
  }

  const teacher = await User.findOneAndUpdate(
    { _id: id, role: { $in: ["teacher", "head"] } },
    { ...rest, school: rest.school || null },
    { new: true }
  )
    .select("-password")
    .populate({ path: "school", select: "name", strictPopulate: false })
    .populate({ path: "department", select: "name", strictPopulate: false })
    .lean();
  if (!teacher) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(JSON.parse(JSON.stringify(teacher)));
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }
  const { id } = await params;
  await connectDB();

  if (writer.role === "head") {
    if (!(await headCanManageTeacher(id, writer.deptId))) {
      return NextResponse.json(
        { error: "This teacher has no course in your department" },
        { status: 403 }
      );
    }
    // Never let a head delete another head
    const target = await User.findById(id).select("role").lean();
    if (target?.role === "head") {
      return NextResponse.json({ error: "Cannot delete a department head" }, { status: 403 });
    }
  }

  await User.findOneAndDelete({ _id: id, role: { $in: ["teacher", "head"] } });
  return NextResponse.json({ message: "Deleted" });
}
