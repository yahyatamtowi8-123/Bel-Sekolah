export interface FullscreenDocumentLike {
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
  exitFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export interface FullscreenElementLike {
  requestFullscreen?: () => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export function getActiveFullscreenElement(
  doc: FullscreenDocumentLike | null | undefined =
    typeof document !== 'undefined'
      ? (document as unknown as FullscreenDocumentLike)
      : undefined
): Element | null {
  if (!doc) return null;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function isDocumentFullscreen(
  doc?: FullscreenDocumentLike | null
): boolean {
  return Boolean(getActiveFullscreenElement(doc));
}

export function isFullscreenSupported(
  doc: FullscreenDocumentLike | null | undefined =
    typeof document !== 'undefined'
      ? (document as unknown as FullscreenDocumentLike)
      : undefined,
  target?: FullscreenElementLike | null
): boolean {
  if (!doc) return false;
  const el =
    target ??
    (typeof document !== 'undefined'
      ? (document.documentElement as unknown as FullscreenElementLike)
      : undefined);
  const hasRequest = Boolean(el?.requestFullscreen || el?.webkitRequestFullscreen);
  if (!hasRequest) return false;
  if (doc.fullscreenEnabled === false && doc.webkitFullscreenEnabled !== true) {
    return false;
  }
  return true;
}

export async function requestElementFullscreen(
  doc: FullscreenDocumentLike | null | undefined =
    typeof document !== 'undefined'
      ? (document as unknown as FullscreenDocumentLike)
      : undefined,
  target?: FullscreenElementLike | null
): Promise<boolean> {
  if (!doc) return false;
  if (getActiveFullscreenElement(doc)) return true;

  const el =
    target ??
    (typeof document !== 'undefined'
      ? (document.documentElement as unknown as FullscreenElementLike)
      : undefined);
  if (!el) return false;

  try {
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen();
      return true;
    }
    if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function exitDocumentFullscreen(
  doc: FullscreenDocumentLike | null | undefined =
    typeof document !== 'undefined'
      ? (document as unknown as FullscreenDocumentLike)
      : undefined
): Promise<boolean> {
  if (!doc) return false;
  if (!getActiveFullscreenElement(doc)) return true;

  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
      return true;
    }
    if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function toggleAppFullscreen(
  doc?: FullscreenDocumentLike | null,
  target?: FullscreenElementLike | null
): Promise<boolean> {
  if (isDocumentFullscreen(doc)) {
    return exitDocumentFullscreen(doc);
  }
  return requestElementFullscreen(doc, target);
}
