import { useEffect, useState } from 'react';
import { removeDarkLogoBackground } from '@/utils/logoUtils';

/**
 * Hook que remove automaticamente o fundo preto sólido de logomarcas enviadas (JPG/PNG),
 * mantendo o emblema intacto com transparência real em temas claros e escuros.
 */
export function useTransparentLogo(src?: string | null): {
  src: string | null;
  ready: boolean;
} {
  const [processedSrc, setProcessedSrc] = useState<string | null>(src || null);
  const [ready, setReady] = useState<boolean>(!src);

  useEffect(() => {
    if (!src) {
      setProcessedSrc(null);
      setReady(true);
      return;
    }

    let cancelled = false;
    setReady(false);

    removeDarkLogoBackground(src)
      .then((result) => {
        if (!cancelled) {
          setProcessedSrc(result);
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProcessedSrc(src);
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [src]);

  return { src: processedSrc, ready };
}

export default useTransparentLogo;
