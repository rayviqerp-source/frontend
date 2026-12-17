"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/**
 * Reusable image uploader for profile photos and banners.
 *
 * The demo store persists to localStorage, so large photos are downscaled and
 * compressed to a data URL before they are handed to the caller. Nothing is
 * uploaded to a server in this demo.
 */
export function ImageUploadField({
  label,
  hint,
  value,
  onChange,
  aspect = "square",
  maxDimension = aspect === "banner" ? 1200 : 512,
}: {
  label: string;
  hint?: string;
  value?: string;
  onChange: (value: string | undefined) => void;
  aspect?: "banner" | "square";
  maxDimension?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleFile = (file: File) => {
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("Image is too large — choose one under 12 MB.");
      return;
    }
    setBusy(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setError("Could not read that image. Try another file.");
      setBusy(false);
    };
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => {
        setError("Could not open that image. Try another file.");
        setBusy(false);
      };
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setError("Image processing is not available in this browser.");
          setBusy(false);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onChange(canvas.toDataURL("image/jpeg", 0.82));
        setBusy(false);
      };
      img.src = String(reader.result ?? "");
    };
    reader.readAsDataURL(file);
  };

  return (
    <div>
      <p className="text-[13px] font-medium text-ink">{label}</p>
      {hint && <p className="mt-0.5 text-[12px] leading-5 text-ink-muted">{hint}</p>}

      {value ? (
        <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface-alt">
          <div className={cn("relative w-full bg-brand-50", aspect === "banner" ? "aspect-[3/1]" : "aspect-square max-w-40")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- locally uploaded demo image */}
            <img src={value} alt={`${label} preview`} className="absolute inset-0 h-full w-full object-cover" />
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-2 py-2">
            <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
              <ImagePlus className="h-3.5 w-3.5" aria-hidden /> Replace
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(undefined)}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-2 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-surface-alt px-4 py-6 text-center transition-colors hover:border-brand-400 hover:bg-brand-50/40"
        >
          <ImagePlus className="h-5 w-5 text-brand-600" aria-hidden />
          <span className="text-[13px] font-medium text-ink">Upload image</span>
          <span className="text-[11px] text-ink-faint">JPG, PNG — stored locally in this demo</span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />
      {busy && <p className="mt-1 text-[11px] text-ink-faint">Preparing image…</p>}
      {error && <p className="mt-1 text-[11px] text-danger-600">{error}</p>}
    </div>
  );
}
