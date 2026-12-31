import { redirect } from "next/navigation";

/** Every School Owner page has its own route; an unknown path goes to the Overview. */
export default function SchoolOwnerUnknownPage() {
  redirect("/owner");
}
