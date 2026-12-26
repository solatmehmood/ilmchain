import { redirect } from "next/navigation";

export default function AdminTestReportsPage() {
  redirect("/admin/exams?tab=tests");
}
