"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { CITY_COORDS } from "@/lib/geo";

export interface MapEngineer {
  id: string;
  name: string;
  city: string;
  rating?: number;
  availability?: string;
  latitude?: number;
  longitude?: number;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch,
  );

/**
 * OpenStreetMap/Leaflet map of engineers with demo coordinates. Marker click
 * opens the same public profile the cards link to (where booking requires
 * sign-in). Client-only: Leaflet needs the browser DOM.
 */
export default function EngineerMap({
  engineers,
  centerCity,
}: {
  engineers: MapEngineer[];
  centerCity?: string;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;

    (async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      const fallback = engineers.find((e) => e.latitude != null && e.longitude != null);
      const center =
        (centerCity && CITY_COORDS[centerCity]) ||
        (fallback?.latitude != null && fallback.longitude != null
          ? { latitude: fallback.latitude, longitude: fallback.longitude }
          : { latitude: 22.9734, longitude: 78.6569 });

      map = L.map(containerRef.current, { scrollWheelZoom: false }).setView(
        [center.latitude, center.longitude],
        7,
      );
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18,
      }).addTo(map);

      for (const engineer of engineers) {
        if (engineer.latitude == null || engineer.longitude == null) continue;
        const color =
          engineer.availability === "available"
            ? "#16a34a"
            : engineer.availability === "busy"
              ? "#f59e0b"
              : "#94a3b8";
        const icon = L.divIcon({
          className: "",
          html: `<span style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:${color};color:#fff;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.3);border:2px solid #fff">${escapeHtml(engineer.name.charAt(0))}</span>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        const marker = L.marker([engineer.latitude, engineer.longitude], { icon }).addTo(map);
        marker.bindPopup(
          `<strong>${escapeHtml(engineer.name)}</strong><br/>${escapeHtml(engineer.city)} · ${engineer.rating ? engineer.rating.toFixed(1) : "New"}`,
        );
        marker.on("click", () => router.push(`/marketplace/${engineer.id}`));
      }
    })();

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [engineers, centerCity, router]);

  return (
    <div
      ref={containerRef}
      className="h-44 w-full rounded-xl border border-line bg-surface-alt sm:h-52"
      aria-label="Map of nearby engineers"
    />
  );
}
