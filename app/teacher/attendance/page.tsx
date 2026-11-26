import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import AttendancePageClient from "./AttendancePageClient";
import { getServerToday } from "@/lib/today";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; month?: string; year?: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");

  const params = await searchParams;
  // "Today" is computed on the server in the institution's timezone so that
  // every device (mobile or desktop) sees the same date.
  const today = getServerToday();

  return (
    <AttendancePageClient
      initialCourseId={params.course ?? ""}
      initialMonth={Number(params.month ?? today.month)}
      initialYear={Number(params.year ?? today.year)}
      today={today}
    />
  );
}
