"use client";

import { useParams } from "next/navigation";
import { StaffLinkScreen } from "@/features/staff/staff-link-screen";

/** Dedicated Carwash & Detailing staff screen (/s/[token], modeled on Barbers.ph /b/[token]). */
export default function StaffLinkPage() {
  const { token } = useParams<{ token: string }>();
  return <StaffLinkScreen token={token} />;
}
