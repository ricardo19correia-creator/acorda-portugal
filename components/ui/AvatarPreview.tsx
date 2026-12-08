'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X, ZoomIn, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { DEFAULT_AVATAR, getAvatarById } from '@/lib/avatars';
import styles from './avatar-prestige.module.css';

interface AvatarPreviewData {
  src: string;
  name: string;
  ownerId?: string | null;
}

const AvatarPreviewContext = createContext<((avatar: AvatarPreviewData) => void) | null>(null);

export function useAvatarPreview() {
  return useContext(AvatarPreviewContext);
}

/** Read-only, accessible viewer shared by all official player avatars. */
export function AvatarPreviewProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [avatar, setAvatar] = useState<AvatarPreviewData | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openPreview = useCallback((next: AvatarPreviewData) => setAvatar(next), []);
  const item = getAvatarById(avatar?.src);
  const isMine = Boolean(user?.uid && avatar?.ownerId === user.uid && !user.isAnonymous);
  const rarity = { comum: 'Comum', raro: 'Raro', epico: 'Épico', lendario: 'Lendário', mitico: 'Mítico' }[item.rarity || 'comum'];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (avatar && dialog && !dialog.open) dialog.showModal();
  }, [avatar]);

  function closePreview() { dialogRef.current?.close(); }

  return (
    <AvatarPreviewContext.Provider value={openPreview}>
      {children}
      <dialog ref={dialogRef} aria-labelledby="avatar-preview-title" onClose={() => setAvatar(null)}
        onClick={event => { if (event.target === event.currentTarget) closePreview(); }}
        className="fixed inset-0 m-auto w-[min(94vw,42rem)] max-w-none max-h-[92dvh] overflow-y-auto rounded-tl-sm rounded-br-sm rounded-tr-2xl rounded-bl-2xl border border-amber-300/50 bg-[#0b1810] text-white shadow-[0_0_48px_rgba(203,168,85,0.2)] backdrop:bg-black/85 backdrop:backdrop-blur-sm">
        {avatar && (
          <div className="p-3 sm:p-5">
            <header className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300"><ZoomIn className="h-4 w-4" aria-hidden="true" /> Avatar ampliado</p>
                <h2 id="avatar-preview-title" className="truncate text-base font-black sm:text-lg">{avatar.name}</h2>
              </div>
              <button type="button" autoFocus aria-label="Fechar avatar ampliado" title="Fechar" onClick={closePreview}
                className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-tl-sm rounded-br-sm rounded-tr-xl rounded-bl-xl border border-amber-300/30 bg-[#203b2a] text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-amber-300"><X className="h-5 w-5" aria-hidden="true" /></button>
            </header>
            <div className={styles.preview} data-avatar-rarity={item.rarity || 'comum'}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.image} alt={item.name} className="mx-auto block w-full max-h-[52dvh] rounded-2xl object-contain" onError={event => { if (event.currentTarget.getAttribute('src') !== DEFAULT_AVATAR.image) event.currentTarget.src = DEFAULT_AVATAR.image; }} />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">{rarity} · {item.currency === 'merit' ? 'Por mérito' : item.currency === 'free' ? 'Coleção inicial' : 'Coleção oficial'}</p><p className="text-sm font-bold text-white">{item.name}</p></div>
              {isMine && <Link href="/perfil?editar=1" onClick={closePreview} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300/40 bg-[#24462f] px-3 py-2 text-sm font-bold text-amber-100"><ShoppingBag className="h-4 w-4" aria-hidden="true" /> Escolher avatar</Link>}
            </div>
          </div>
        )}
      </dialog>
    </AvatarPreviewContext.Provider>
  );
}
