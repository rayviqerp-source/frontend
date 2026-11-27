"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/ui/states";

/** Retired client repair-request tracker — redirects to the client home. */
export default function RetiredRepairRequestDetailPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/client");
  }, [router]);

  return <LoadingScreen label="Redirecting to your dashboard…" />;
}
