import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Student from "@/models/Student";
import { getWriterRole } from "@/lib/roleGuard";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await connectDB();
  const student = await Student.findById(id)
    .populate("school", "name")
    .populate("department", "name")
    .populate("enrolledCourses", "name code schedule");
  if (!student) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(student);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }
  const { id } = await params;
  await connectDB();
  const body = await req.json();

  // A head may only edit students of their own department
  if (writer.role === "head") {
    const target = await Student.findById(id).select("department").lean();
    if (!target || String(target.department) !== String(writer.deptId)) {
      return NextResponse.json({ error: "Not in your department" }, { status: 403 });
    }
    // Lock the department/school to the head's own
    delete body.department;
    delete body.school;
  }

  // Convert empty optional strings to undefined so they clear the field
  for (const key of ["phone", "block", "dormNumber", "batch", "section", "email"]) {
    if (body[key] === "") body[key] = undefined;
  }
  const student = await Student.findByIdAndUpdate(id, body, { new: true });
  if (!student) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(student);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }
  const { id } = await params;
  await connectDB();

  if (writer.role === "head") {
    const target = await Student.findById(id).select("department").lean();
    if (!target || String(target.department) !== String(writer.deptId)) {
      return NextResponse.json({ error: "Not in your department" }, { status: 403 });
    }
  }

  await Student.findByIdAndDelete(id);
  return NextResponse.json({ message: "Deleted" });
}
