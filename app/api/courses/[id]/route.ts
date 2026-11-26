import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Course from "@/models/Course";
import "@/models/Semester";
import { getWriterRole } from "@/lib/roleGuard";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await connectDB();
  const course = await Course.findById(id)
    .populate("department", "name")
    .populate("teacher", "name email")
    .populate("semester", "name academicYear isActive")
    .lean();
  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(JSON.parse(JSON.stringify(course)));
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }
  const { id } = await params;
  await connectDB();
  const body = await req.json();

  if (writer.role === "head") {
    const target = await Course.findById(id).select("department").lean();
    if (!target || String(target.department) !== String(writer.deptId)) {
      return NextResponse.json({ error: "Not in your department" }, { status: 403 });
    }
    // Lock the department to the head's own
    delete body.department;
  }

  const course = await Course.findByIdAndUpdate(
    id,
    { ...body, semester: body.semester || null },
    { new: true }
  ).lean();
  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(JSON.parse(JSON.stringify(course)));
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }
  const { id } = await params;
  await connectDB();

  if (writer.role === "head") {
    const target = await Course.findById(id).select("department").lean();
    if (!target || String(target.department) !== String(writer.deptId)) {
      return NextResponse.json({ error: "Not in your department" }, { status: 403 });
    }
  }

  await Course.findByIdAndDelete(id);
  return NextResponse.json({ message: "Deleted" });
}
