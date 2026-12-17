"use client";

import type { ShapeType } from "@/lib/quill/types";

export function ShapeIcon({
  shape,
  className = "h-5 w-5",
  color = "currentColor",
}: {
  shape: ShapeType;
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {shape === "loose_coil" && (
        <>
          <circle cx="16" cy="16" r="11" />
          <path d="M16 16c0-2 1.8-3 3.2-2.2 2 1.2 2.2 4.3.5 6-2.2 2.2-6 1.8-7.6-.8-1.8-3-.7-7.2 2.6-8.6" />
        </>
      )}
      {shape === "tight_coil" && (
        <>
          <circle cx="16" cy="16" r="11" />
          <circle cx="16" cy="16" r="7.5" />
          <circle cx="16" cy="16" r="4" />
          <circle cx="16" cy="16" r="1.2" fill={color} />
        </>
      )}
      {shape === "marquise" && (
        <>
          <path d="M4 16C9 8.5 23 8.5 28 16C23 23.5 9 23.5 4 16Z" />
          <path d="M10.5 16c2.5-3.2 8.5-3.2 11 0-2.5 3.2-8.5 3.2-11 0Z" />
        </>
      )}
      {shape === "teardrop" && (
        <>
          <path d="M27.5 16C22 10 14 7 9.5 9.5 5 12 5 20 9.5 22.5 14 25 22 22 27.5 16Z" />
          <circle cx="13" cy="16" r="3.5" />
        </>
      )}
      {shape === "curved_teardrop_left" && (
        <>
          <path d="M26 10C20 9 13 8.5 9 12.5 5.5 16 7 22.5 12 23.5 17 24.5 22 18 26 10Z" />
          <circle cx="13" cy="17.5" r="3" />
        </>
      )}
      {shape === "curved_teardrop_right" && (
        <>
          <path d="M26 22C20 23 13 23.5 9 19.5 5.5 16 7 9.5 12 8.5 17 7.5 22 14 26 22Z" />
          <circle cx="13" cy="14.5" r="3" />
        </>
      )}
      {shape === "heart" && (
        <>
          <path d="M16 26.5C16 26.5 5.5 19.5 5.5 12.2 5.5 8.5 8.4 6 11.7 6c2 0 3.5 1 4.3 2.5C16.8 7 18.3 6 20.3 6 23.6 6 26.5 8.5 26.5 12.2 26.5 19.5 16 26.5 16 26.5Z" />
          <circle cx="11.5" cy="12.5" r="2.2" />
          <circle cx="20.5" cy="12.5" r="2.2" />
        </>
      )}
      {shape === "square" && (
        <>
          <rect x="6" y="6" width="20" height="20" rx="3.5" />
          <rect x="11" y="11" width="10" height="10" rx="2" />
        </>
      )}
      {shape === "diamond" && (
        <>
          <path d="M16 4.5 27.5 16 16 27.5 4.5 16Z" />
          <path d="M16 10.5 21.5 16 16 21.5 10.5 16Z" />
        </>
      )}
      {shape === "s_scroll" && (
        <path d="M9.5 18.5c-2.8 0-4.5-2.2-4-4.8.5-2.5 3.3-4.2 6-3 2.8 1.2 4.5 5.3 7.5 6.8 3 1.5 6.5.2 7.2-2.6.6-2.5-1.2-5-3.8-5.2-2.2-.2-3.8 1.4-3.6 3.3M9.5 18.5c2 0 3.2-1.5 3-3.2" />
      )}
    </svg>
  );
}
