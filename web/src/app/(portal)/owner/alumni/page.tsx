import { AlumniView } from "@/components/promotion/AlumniView";
import { OwnerAlumniView } from "@/components/executive/OwnerAlumniView";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function Page() {
  return isSupabaseConfigured() ? <OwnerAlumniView /> : <AlumniView role="group" />;
}
