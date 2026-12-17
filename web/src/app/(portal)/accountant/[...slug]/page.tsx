import { redirect } from "next/navigation";

/** Every accountant page has its own route; an unknown path goes to the Overview. */
export default function AccountantUnknownPage() {
  redirect("/accountant");
}
