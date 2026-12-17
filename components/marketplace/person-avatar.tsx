"use client";

import { useStore } from "@/lib/store";
import { PersonPhoto } from "@/components/ui/person-photo";

/**
 * Marketplace avatar — thin wrapper over the shared `PersonPhoto` component so
 * the marketplace, the home page and the client app all show the same photo
 * for a given engineer id. If the engineer uploaded their own photo it is used
 * everywhere automatically; no caller markup needs to change.
 */
export function PersonAvatar({
  id,
  name,
  className = "",
  backgroundColor,
}: {
  id: string;
  name: string;
  className?: string;
  backgroundColor?: string;
}) {
  const { state } = useStore();
  const uploaded = state.engineers.find((e) => e.id === id)?.photoUrl;

  return (
    <PersonPhoto
      id={id}
      name={name}
      className={className}
      backgroundColor={backgroundColor}
      src={uploaded}
    />
  );
}
