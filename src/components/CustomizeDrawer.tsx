"use client";

import { useState } from "react";
import { X, Upload, Camera, Check, Lock, ShieldCheck } from "lucide-react";
import type { RoomMeta } from "@/hooks/useSignaling";
import type { ViewerPermissions } from "@/lib/validators";

interface Props {
  meta: RoomMeta;
  videoEl?: HTMLVideoElement | null;
  onSave: (next: Partial<RoomMeta> & { password?: string | null }) => Promise<void>;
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

const DEFAULT_PERMS: ViewerPermissions = {
  allowFlip: false,
  allowTorch: false,
  allowMicControl: false,
  allowVideoControl: false,
  allowLockScreen: false,
};

export function CustomizeDrawer({ meta, videoEl, onSave, onClose }: Props) {
  const [title, setTitle] = useState(meta.title);
  const [template, setTemplate] = useState<RoomMeta["template"]>(meta.template);
  const [watermarkText, setWatermarkText] = useState(meta.watermarkText || "");
  const [watermarkLogo, setWatermarkLogo] = useState<string | null>(meta.watermarkLogo);
  const [watermarkPos, setWatermarkPos] = useState<RoomMeta["watermarkPos"]>(meta.watermarkPos);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(meta.thumbnailUrl);
  const [aspectMode, setAspectMode] = useState<RoomMeta["aspectMode"]>(meta.aspectMode);
  const [password, setPassword] = useState("");
  const [clearPassword, setClearPassword] = useState(false);
  const [perms, setPerms] = useState<ViewerPermissions>(meta.viewerPermissions ?? DEFAULT_PERMS);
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

  const setPreset = (preset: "none" | "standard" | "full") => {
    if (preset === "none") {
      setPerms(DEFAULT_PERMS);
    } else if (preset === "standard") {
      setPerms({
        allowFlip: true,
        allowTorch: true,
        allowMicControl: false,
        allowVideoControl: false,
        allowLockScreen: false,
      });
    } else {
      setPerms({
        allowFlip: true,
        allowTorch: true,
        allowMicControl: true,
        allowVideoControl: true,
        allowLockScreen: true,
      });
    }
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
        viewerPermissions: perms,
        ...(clearPassword ? { password: null } : password ? { password } : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center">
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-zinc-950/95 p-5 text-white shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">Stream Settings</h2>
          <button onClick={onClose} className="rounded-full bg-white/10 p-2 hover:bg-white/15">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Camera Title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/5 px-3 text-white outline-none focus:border-emerald-500"
            />
          </div>

          {/* Viewer Remote Control Permissions */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <ShieldCheck size={14} /> Viewer Remote Control
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPreset("none")}
                  className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:bg-white/10"
                >
                  View Only
                </button>
                <button
                  type="button"
                  onClick={() => setPreset("full")}
                  className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                >
                  Complete Control
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ["allowTorch", "Torch / Flash"],
                  ["allowFlip", "Flip Camera"],
                  ["allowMicControl", "Mute / Unmute Mic"],
                  ["allowVideoControl", "Pause Video"],
                  ["allowLockScreen", "Lock / Blackout"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2 rounded-xl bg-white/5 px-2.5 py-2"
                >
                  <input
                    type="checkbox"
                    checked={perms[key]}
                    onChange={(e) => setPerms((p) => ({ ...p, [key]: e.target.checked }))}
                    className="accent-emerald-500"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Room Password */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="mb-1.5 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Lock size={13} /> Room Password {meta.hasPassword ? "(Active)" : "(Optional)"}
              </label>
              {meta.hasPassword && (
                <button
                  type="button"
                  onClick={() => setClearPassword((v) => !v)}
                  className="text-[11px] text-rose-400"
                >
                  {clearPassword ? "Keeping current" : "Remove password"}
                </button>
              )}
            </div>
            <input
              type="password"
              value={password}
              disabled={clearPassword}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={meta.hasPassword ? "Enter new password to change" : "Set password..."}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Overlay Template
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["minimal", "security", "studio", "news"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTemplate(t)}
                  className={`min-h-[42px] rounded-xl border px-3 py-2 text-left capitalize transition ${
                    template === t
                      ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                      : "border-white/10 bg-white/5 text-zinc-300"
                  }`}
                >
                  {t === "security" ? "Security CCTV" : t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Aspect Ratio
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["auto", "portrait", "landscape"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAspectMode(m)}
                  className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold capitalize ${
                    aspectMode === m
                      ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                      : "border-white/10 bg-white/5 text-zinc-300"
                  }`}
                >
                  {m === "auto" ? "Auto Detect" : m === "portrait" ? "9:16 Phone" : "16:9 Wide"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Watermark Text
              </label>
              <input
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="@Sentinel"
                maxLength={40}
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-white/5 px-3 text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Corner
              </label>
              <select
                value={watermarkPos}
                onChange={(e) => setWatermarkPos(e.target.value as RoomMeta["watermarkPos"])}
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-white outline-none"
              >
                <option value="top-left">Top Left</option>
                <option value="top-right">Top Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Logo / Watermark Image
            </label>
            <div className="flex items-center gap-2">
              <label className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 font-medium hover:bg-white/10">
                <Upload size={15} />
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
                  className="min-h-[42px] rounded-xl bg-rose-500/20 px-3 text-xs text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Thumbnail / Poster
            </label>
            <div className="flex items-center gap-2">
              {videoEl && (
                <button
                  type="button"
                  onClick={captureThumbnail}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 font-medium"
                >
                  <Camera size={15} />
                  <span>Capture Frame</span>
                </button>
              )}
              <label className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 font-medium">
                <Upload size={15} />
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
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 font-semibold text-white shadow-lg shadow-emerald-500/20 active:scale-95 transition"
          >
            <Check size={18} />
            {saving ? "Saving..." : "Apply Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
