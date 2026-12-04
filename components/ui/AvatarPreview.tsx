'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X, ZoomIn } from 'lucide-react';
import { DEFAULT_AVATAR } from '@/lib/avatars';

interface AvatarPreviewData {
  src: string;
  name: string;
}

const AvatarPreviewContext = createContext<((avatar: AvatarPreviewData) => void) | null>(null);

export function useAvatarPreview() {
  return useContext(AvatarPreviewContext);
}

/** One accessible viewer for every player avatar, above cards, menus and arenas. */
export function AvatarPreviewProvider({ children }: { children: React.ReactNode }) {
  const [avatar, setAvatar] = useState<AvatarPreviewData | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const openPreview = useCallback((next: AvatarPreviewData) => {
    setAvatar(next);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (avatar && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [avatar]);

  return (
    <AvatarPreviewContext.Provider value={openPreview}>
      {children}
      <dialog
        ref={dialogRef}
        aria-labelledby="avatar-preview-title"
        onClose={() => setAvatar(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-0 m-auto w-[min(94vw,42rem)] max-w-none max-h-[92dvh] overflow-y-auto rounded-3xl border border-cyan-400/40 bg-slate-950 text-white shadow-[0_0_48px_rgba(34,211,238,0.2)] backdrop:bg-black/85 backdrop:backdrop-blur-sm"
      >
        {avatar && (
          <div className="p-3 sm:p-5">
            <header className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                  <ZoomIn className="h-4 w-4" aria-hidden="true" /> Avatar ampliado
                </p>
                <h2 id="avatar-preview-title" className="truncate text-base font-black sm:text-lg">{avatar.name}</h2>
              </div>
              <button
                type="button"
                autoFocus
                aria-label="Fechar avatar ampliado"
                title="Fechar"
                onClick={() => dialogRef.current?.close()}
                className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border border-white/15 bg-slate-800 text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            {/* Use the unmasked source at full size, without stretching or cutting the portrait. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={avatar.src}
              src={avatar.src}
              alt={avatar.name}
              className="mx-auto block max-h-[calc(92dvh-6rem)] w-full rounded-2xl bg-black/30 object-contain"
              onError={(event) => {
                if (event.currentTarget.getAttribute('src') !== DEFAULT_AVATAR.image) {
                  event.currentTarget.src = DEFAULT_AVATAR.image;
                }
              }}
            />
          </div>
        )}
      </dialog>
    </AvatarPreviewContext.Provider>
  );
}
