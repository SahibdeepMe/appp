"use client";

import { useState } from "react";
import { Lock } from "lucide-react";

interface Props {
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

export function PasswordModal({ onSubmit, onCancel }: Props) {
  const [pw, setPw] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 px-4 backdrop-blur-xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (pw) onSubmit(pw);
        }}
        className="w-full max-w-sm space-y-4 rounded-3xl border border-white/10 bg-zinc-950 p-6 text-white shadow-2xl"
      >
        <div className="flex items-center gap-2.5 text-emerald-400">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15">
            <Lock size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Password Protected</h2>
            <p className="text-xs text-zinc-400">Enter the camera password to watch</p>
          </div>
        </div>

        <input
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="Room password"
          autoFocus
          required
          className="min-h-[48px] w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white outline-none focus:border-emerald-500"
        />

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] flex-1 rounded-2xl bg-white/5 text-sm font-semibold text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[46px] flex-1 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-semibold text-white"
          >
            Unlock
          </button>
        </div>
      </form>
    </div>
  );
}
