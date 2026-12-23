"use client";

import Image from "next/image";
import { RESTAURANT_NAME } from "@/lib/branding";
import restaurantLogo from "../../public/images/logo-fondo-oscuro.webp";

interface LogoProps {
  className?: string;
  size?: number | "sm" | "md" | "lg";
  showText?: boolean;
  orientation?: "horizontal" | "vertical";
  variant?: "badge" | "combined";
}

export default function Logo({
  className = "",
  size = 48,
  showText = true,
  orientation = "horizontal",
  variant = "combined"
}: LogoProps) {
  const numSize = typeof size === "number" ? size : size === "sm" ? 36 : size === "lg" ? 64 : 48;

  const showName = showText && variant === "combined";
  const mark = (
    <Image
      src={restaurantLogo}
      alt={showName ? "" : RESTAURANT_NAME}
      width={numSize}
      height={numSize}
      className="brand-mark shrink-0 object-contain"
      style={{ width: numSize, height: numSize }}
      priority
    />
  );

  if (!showName) return <div className={`shrink-0 ${className}`}>{mark}</div>;

  return (
    <div className={`flex items-center gap-3 ${orientation === "vertical" ? "flex-col text-center" : ""} ${className}`}>
      {mark}
      <span className="max-w-48 text-sm font-black leading-tight text-brand-100">
        {RESTAURANT_NAME}
      </span>
    </div>
  );
}

