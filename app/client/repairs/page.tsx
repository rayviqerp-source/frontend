"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/ui/states";

/** Retired client repair-request directory — redirects to the client home. */
export default function RetiredRepairRequestsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/client");
  }, [router]);

  return <LoadingScreen label="Redirecting to your dashboard…" />;
}
