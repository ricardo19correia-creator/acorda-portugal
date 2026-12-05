'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X, ZoomIn, ImagePlus, Check, Loader2 } from 'lucide-react';
import { updateProfile } from 'firebase/auth';
import { useAuth } from '@/components/auth-provider';
import { auth } from '@/lib/firebase';
import { DEFAULT_AVATAR } from '@/lib/avatars';
import { isPersonalAvatarUrl } from '@/lib/personal-avatar';
import { preparePersonalAvatar } from '@/lib/personal-avatar-client';

interface AvatarPreviewData {
  src: string;
  name: string;
  ownerId?: string | null;
}

const AvatarPreviewContext = createContext<((avatar: AvatarPreviewData) => void) | null>(null);

export function useAvatarPreview() {
  return useContext(AvatarPreviewContext);
}

/** One accessible viewer for every player avatar, above cards, menus and arenas. */
export function AvatarPreviewProvider({ children }: { children: React.ReactNode }) {
  const { user, updateProfileLocally } = useAuth();
  const [avatar, setAvatar] = useState<AvatarPreviewData | null>(null);
  const [pending, setPending] = useState<{ file: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const canEdit = Boolean(user?.uid && !user.isAnonymous && avatar?.ownerId === user.uid);

  const openPreview = useCallback((next: AvatarPreviewData) => {
    setPending(null);
    setError('');
    setMessage('');
    setAvatar(next);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (avatar && dialog && !dialog.open) dialog.showModal();
  }, [avatar]);

  useEffect(() => {
    return () => { if (pending) URL.revokeObjectURL(pending.url); };
  }, [pending]);

  async function selectPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !canEdit || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const prepared = await preparePersonalAvatar(file);
      setPending({ file: prepared, url: URL.createObjectURL(prepared) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir esta fotografia.');
    } finally { setBusy(false); }
  }

  async function savePhoto() {
    const currentUser = auth.currentUser;
    if (!canEdit || busy || !pending || !currentUser || currentUser.uid !== avatar?.ownerId || currentUser.isAnonymous) return;
    const ownerId = currentUser.uid;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/avatar/photo', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' },
        body: pending.file,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok || !isPersonalAvatarUrl(result.photoURL, ownerId)) {
        throw new Error(typeof result?.error === 'string' ? result.error : 'Não foi possível guardar a fotografia.');
      }
      if (auth.currentUser?.uid !== ownerId) return;
      const photoURL: string = result.photoURL;
      // The server is authoritative, but update local state immediately for this device.
      updateProfileLocally(prev => prev?.uid === ownerId ? {
        ...prev, photoURL, equipped: { ...prev.equipped, avatar: photoURL },
      } : prev);
      try {
        localStorage.setItem('user_equipped_avatar', photoURL);
        window.dispatchEvent(new Event('avatarChanged'));
        window.dispatchEvent(new Event('inventory_updated'));
      } catch {}
      setAvatar(prev => prev?.ownerId === ownerId ? { ...prev, src: photoURL } : prev);
      setPending(null);
      setMessage('Fotografia guardada! Já é o teu avatar público.');
      // Keep Firebase Authentication's local fallback up to date as well.
      void updateProfile(currentUser, { photoURL }).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao enviar a fotografia.');
    } finally { setBusy(false); }
  }

  function closePreview() {
    if (!busy) dialogRef.current?.close();
  }

  return (
    <AvatarPreviewContext.Provider value={openPreview}>
      {children}
      <dialog
        ref={dialogRef}
        aria-labelledby="avatar-preview-title"
        onCancel={event => { if (busy) event.preventDefault(); }}
        onClose={() => { setAvatar(null); setPending(null); setError(''); setMessage(''); }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closePreview();
        }}
        className="fixed inset-0 m-auto w-[min(94vw,42rem)] max-w-none max-h-[92dvh] overflow-y-auto rounded-tl-sm rounded-br-sm rounded-tr-2xl rounded-bl-2xl border border-amber-300/50 bg-[#0b1810] text-white shadow-[0_0_48px_rgba(203,168,85,0.2)] backdrop:bg-black/85 backdrop:backdrop-blur-sm"
      >
        {avatar && (
          <div className="p-3 sm:p-5">
            <header className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  <ZoomIn className="h-4 w-4" aria-hidden="true" /> Avatar ampliado
                </p>
                <h2 id="avatar-preview-title" className="truncate text-base font-black sm:text-lg">{avatar.name}</h2>
              </div>
              <button
                type="button"
                autoFocus
                aria-label="Fechar avatar ampliado"
                title="Fechar"
                disabled={busy}
                onClick={closePreview}
                className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-tl-sm rounded-br-sm rounded-tr-xl rounded-bl-xl border border-amber-300/30 bg-[#203b2a] text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-amber-300 disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={canEdit && pending ? pending.url : avatar.src}
              src={canEdit && pending ? pending.url : avatar.src}
              alt={canEdit && pending ? 'Pré-visualização da nova fotografia' : avatar.name}
              className={`mx-auto block w-full rounded-2xl bg-black/30 object-contain ${canEdit ? 'max-h-[52dvh]' : 'max-h-[calc(92dvh-6rem)]'}`}
              onError={(event) => {
                if (event.currentTarget.getAttribute('src') !== DEFAULT_AVATAR.image) {
                  event.currentTarget.src = DEFAULT_AVATAR.image;
                }
              }}
            />
            {canEdit && (
              <div className="mt-3 space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-950/20 p-3">
                <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={selectPhoto} aria-label="Selecionar fotografia do dispositivo" />
                <div className="flex gap-2 flex-wrap">
                  <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-tl-sm rounded-br-sm rounded-tr-xl rounded-bl-xl border border-amber-300/40 bg-[#24462f] px-3 py-2 text-sm font-bold text-amber-100 hover:brightness-110 disabled:opacity-50">
                    <ImagePlus className="h-5 w-5 shrink-0" aria-hidden="true" /> {pending ? 'Escolher outra imagem' : 'Carregar foto do telemóvel'}
                  </button>
                  {pending && (
                    <button type="button" disabled={busy} onClick={savePhoto} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-tl-sm rounded-br-sm rounded-tr-xl rounded-bl-xl border border-amber-200/60 bg-gradient-to-b from-amber-100 to-amber-600 px-3 py-2 text-sm font-black text-slate-950 hover:brightness-110 disabled:opacity-50">
                      {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Check className="h-5 w-5" aria-hidden="true" />} Guardar como avatar
                    </button>
                  )}
                </div>
                {pending && !busy && <button type="button" onClick={() => setPending(null)} className="text-xs font-semibold text-slate-400 underline underline-offset-2">Cancelar alteração</button>}
                <p className="text-xs text-slate-300">A fotografia que guardares será a tua imagem de perfil pública no jogo, visível a todos. Escolhe uma imagem tua que queiras partilhar.</p>
                {busy && <p role="status" className="flex items-center gap-2 text-sm text-amber-200"><Loader2 className="h-4 w-4 animate-spin" /> A processar fotografia…</p>}
                {error && <p role="alert" className="text-sm font-bold text-rose-300">{error}</p>}
                {message && <p role="status" className="text-sm font-bold text-emerald-300">{message}</p>}
              </div>
            )}
          </div>
        )}
      </dialog>
    </AvatarPreviewContext.Provider>
  );
}
