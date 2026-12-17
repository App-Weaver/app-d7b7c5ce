"use client";

import { useEffect, useRef } from "react";
import { renderCardThumbnail } from "@/lib/quill/renderer";
import type { CardDefinition, CardstockId, PlacedCoil, StripFinishId } from "@/lib/quill/types";

export function CardThumbnail({
  card,
  completed,
  placedCoils,
  cardstockId,
  finish,
  className = "h-28 w-21 rounded-lg",
}: {
  card: CardDefinition;
  completed?: boolean;
  placedCoils?: PlacedCoil[];
  cardstockId?: CardstockId;
  finish?: StripFinishId;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    renderCardThumbnail(canvas, card, {
      completed,
      placedCoils,
      cardstockId,
      finish,
    });
  }, [card, completed, placedCoils, cardstockId, finish]);

  return (
    <canvas
      ref={ref}
      width={180}
      height={240}
      className={`block shrink-0 shadow-xs ring-1 ring-amber-950/15 ${className}`}
    />
  );
}
