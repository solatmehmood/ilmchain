import { redirect } from "next/navigation";

/** Every School Admin page has its own route; an unknown path goes to the Overview. */
export default function SchoolAdminUnknownPage() {
  redirect("/admin");
}
