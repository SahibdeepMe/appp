"use client";

import { useState } from "react";
import { X, Upload, Camera, Check } from "lucide-react";
import type { RoomMeta } from "@/hooks/useSignaling";

interface Props {
  meta: RoomMeta;
  videoEl?: HTMLVideoElement | null;
  onSave: (next: Partial<RoomMeta>) => Promise<void>;
  onClose: () => void;
}

function resizeImageFile(file: File, maxDim = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/webp", 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function CustomizeDrawer({ meta, videoEl, onSave, onClose }: Props) {
  const [title, setTitle] = useState(meta.title);
  const [template, setTemplate] = useState<RoomMeta["template"]>(meta.template);
  const [watermarkText, setWatermarkText] = useState(meta.watermarkText || "");
  const [watermarkLogo, setWatermarkLogo] = useState<string | null>(meta.watermarkLogo);
  const [watermarkPos, setWatermarkPos] = useState<RoomMeta["watermarkPos"]>(meta.watermarkPos);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(meta.thumbnailUrl);
  const [aspectMode, setAspectMode] = useState<RoomMeta["aspectMode"]>(meta.aspectMode);
  const [saving, setSaving] = useState(false);

  const captureThumbnail = () => {
    if (!videoEl || videoEl.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 480 / Math.max(videoEl.videoWidth, videoEl.videoHeight));
    canvas.width = Math.round(videoEl.videoWidth * scale);
    canvas.height = Math.round(videoEl.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    setThumbnailUrl(canvas.toDataURL("image/jpeg", 0.75));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        title: title.trim() || "Security Camera",
        template,
        watermarkText: watermarkText.trim() || null,
        watermarkLogo,
        watermarkPos,
        thumbnailUrl,
        aspectMode,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-zinc-900 p-5 text-white sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Customize Stream</h2>
          <button onClick={onClose} className="rounded-full bg-zinc-800 p-2">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
              Camera / Channel Title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              className="min-h-[44px] w-full rounded-xl bg-zinc-800 px-3 text-white outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
              Overlay Template
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["security", "minimal", "studio", "news"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTemplate(t)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-left capitalize transition ${
                    template === t
                      ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                      : "border-zinc-700 bg-zinc-800 text-zinc-300"
                  }`}
                >
                  {t === "security" ? "Security CCTV" : t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
              Aspect Ratio
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["auto", "portrait", "landscape"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAspectMode(m)}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold capitalize ${
                    aspectMode === m
                      ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                      : "border-zinc-700 bg-zinc-800 text-zinc-300"
                  }`}
                >
                  {m === "auto" ? "Auto Detect" : m === "portrait" ? "9:16 Phone" : "16:9 Wide"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                Watermark Text
              </label>
              <input
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="e.g. @Sentinel"
                maxLength={40}
                className="min-h-[44px] w-full rounded-xl bg-zinc-800 px-3 text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                Watermark Corner
              </label>
              <select
                value={watermarkPos}
                onChange={(e) => setWatermarkPos(e.target.value as RoomMeta["watermarkPos"])}
                className="min-h-[44px] w-full rounded-xl bg-zinc-800 px-3 text-white outline-none"
              >
                <option value="top-left">Top Left</option>
                <option value="top-right">Top Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
              Logo / Watermark Image
            </label>
            <div className="flex items-center gap-2">
              <label className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-zinc-800 px-3 font-medium hover:bg-zinc-700">
                <Upload size={16} />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setWatermarkLogo(await resizeImageFile(f, 240));
                  }}
                />
              </label>
              {watermarkLogo && (
                <button
                  type="button"
                  onClick={() => setWatermarkLogo(null)}
                  className="min-h-[44px] rounded-xl bg-rose-600/20 px-3 text-xs text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
              Stream Thumbnail / Poster
            </label>
            <div className="flex items-center gap-2">
              {videoEl && (
                <button
                  type="button"
                  onClick={captureThumbnail}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-800 px-3 font-medium"
                >
                  <Camera size={16} />
                  <span>Capture Frame</span>
                </button>
              )}
              <label className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-zinc-800 px-3 font-medium">
                <Upload size={16} />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setThumbnailUrl(await resizeImageFile(f, 480));
                  }}
                />
              </label>
            </div>
            {thumbnailUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailUrl}
                alt="Thumbnail preview"
                className="mt-2 h-24 w-full rounded-xl object-cover"
              />
            )}
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-semibold text-white active:scale-95 transition"
          >
            <Check size={18} />
            {saving ? "Saving..." : "Apply Customization"}
          </button>
        </div>
      </div>
    </div>
  );
}
