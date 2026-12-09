import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Course from "@/models/Course";
import mongoose from "mongoose";

// POST /api/courses/[id]/close
// body: { close: true } to lock, { close: false } to reopen
// Allowed: admin, department head (own dept), teacher assigned to the course
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const role = (session.user as { role?: string }).role ?? "";
  const userId = (session.user as { id: string }).id;

  const { id } = await params;
  await connectDB();

  const course = await Course.findById(id)
    .select("department teacher isClosed")
    .lean() as unknown as {
      _id: mongoose.Types.ObjectId;
      department: mongoose.Types.ObjectId;
      teacher: mongoose.Types.ObjectId | null;
      isClosed: boolean;
    } | null;

  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Access check:
  // - admin → always allowed
  // - head  → only courses in their own department
  // - teacher → only the course assigned to them
  if (role === "head") {
    const user = await (await import("@/models/User")).default
      .findById(userId)
      .select("department")
      .lean() as unknown as { department?: string } | null;
    if (!user?.department || String(user.department) !== String(course.department)) {
      return NextResponse.json({ error: "Not in your department" }, { status: 403 });
    }
  } else if (role === "teacher") {
    if (!course.teacher || String(course.teacher) !== userId) {
      return NextResponse.json(
        { error: "You can only close your own assigned courses" },
        { status: 403 }
      );
    }
  } else if (role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const closing: boolean = body.close !== false;

  const updated = await Course.findByIdAndUpdate(
    id,
    { isClosed: closing, closedAt: closing ? new Date() : null },
    { new: true }
  ).lean() as unknown as { isClosed?: boolean; closedAt?: Date | null } | null;

  return NextResponse.json({
    isClosed: updated?.isClosed ?? closing,
    closedAt: updated?.closedAt ?? null,
  });
}
