import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Course from "@/models/Course";
import { getWriterRole } from "@/lib/roleGuard";

// POST /api/courses/[id]/close
// body: { close: true } to lock, { close: false } to reopen
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }

  const { id } = await params;
  await connectDB();
  const body = await req.json();
  const closing: boolean = body.close !== false; // default true

  const course = await Course.findById(id).select("department teacher isClosed").lean();
  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // A head may only close courses in their own department
  if (writer.role === "head") {
    if (String(course.department) !== String(writer.deptId)) {
      return NextResponse.json({ error: "Not in your department" }, { status: 403 });
    }
  }

  const updated = await Course.findByIdAndUpdate(
    id,
    {
      isClosed: closing,
      closedAt: closing ? new Date() : null,
    },
    { new: true }
  ).lean();

  return NextResponse.json({
    isClosed: (updated as { isClosed?: boolean })?.isClosed ?? closing,
    closedAt: (updated as { closedAt?: Date | null })?.closedAt ?? null,
  });
}
