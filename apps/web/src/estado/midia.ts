import { useCallback, useSyncExternalStore } from 'react';

export function useMidia(consulta: string): boolean {
  const assinar = useCallback((avisar: () => void) => {
    const midia = matchMedia(consulta);
    midia.addEventListener('change', avisar);
    return () => midia.removeEventListener('change', avisar);
  }, [consulta]);
  return useSyncExternalStore(assinar, () => matchMedia(consulta).matches);
}

export function temWebgl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}
