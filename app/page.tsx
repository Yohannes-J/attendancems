import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export default async function HomePage() {
  const session = await auth();
  if (!session) redirect("/login");

  const role = (session.user as { role?: string }).role;
  if (role === "admin") redirect("/admin");
  if (role === "teacher") redirect("/teacher");
  if (role === "head") redirect("/head");

  redirect("/login");
}
