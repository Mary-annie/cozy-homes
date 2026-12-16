"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Draws a QR code for `value` as crisp SVG (so it prints sharply at any size). */
export function QrImage({ value, size, label }: { value: string; size: number; label: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    QRCode.toString(value || " ", { type: "svg", margin: 1, errorCorrectionLevel: "M" })
      .then((s) => live && setSvg(s))
      .catch(() => live && setSvg(""));
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className="[&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
