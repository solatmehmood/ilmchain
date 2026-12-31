import { redirect } from "next/navigation";

/** Every Super Admin page has its own route; an unknown path goes to the Overview. */
export default function SuperAdminUnknownPage() {
  redirect("/super-admin");
}
