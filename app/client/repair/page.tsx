"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/ui/states";

/**
 * Retired: the public "choose a repair company" directory is no longer part of
 * the client app. OEMs are the clients — they get their inverters serviced via
 * RAYVIQ-verified engineers, not by browsing each other as vendors.
 */
export default function RetiredRepairDirectoryPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/client");
  }, [router]);

  return <LoadingScreen label="Redirecting to your dashboard…" />;
}
