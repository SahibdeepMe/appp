"use client";

import { useEffect, useState } from "react";

export type AspectMode = "auto" | "portrait" | "landscape";

export function useDeviceAspect(roomAspectMode: AspectMode = "auto") {
  const [isPhone, setIsPhone] = useState(false);
  const [isPortraitViewport, setIsPortraitViewport] = useState(true);
  const [fitMode, setFitMode] = useState<"cover" | "contain">("cover");

  useEffect(() => {
    const update = () => {
      const ua = navigator.userAgent || "";
      const mobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      const narrow = window.innerWidth < 768;
      setIsPhone(mobileUA || narrow);
      setIsPortraitViewport(window.innerHeight >= window.innerWidth);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  const effectiveAspect: "portrait" | "landscape" =
    roomAspectMode === "auto"
      ? isPortraitViewport
        ? "portrait"
        : "landscape"
      : roomAspectMode;

  // If viewer is on desktop watching a portrait phone stream (or vice versa), contain avoids cropping
  const videoClass =
    fitMode === "contain"
      ? "h-full w-full object-contain bg-black"
      : effectiveAspect === "portrait" && !isPortraitViewport
        ? "h-full w-full object-contain bg-black"
        : "h-full w-full object-cover";

  return {
    isPhone,
    isPortraitViewport,
    effectiveAspect,
    fitMode,
    setFitMode,
    toggleFitMode: () => setFitMode((m) => (m === "cover" ? "contain" : "cover")),
    videoClass,
  };
}
