import { getApiUrl } from '@/config/environment';

/**
 * Verifica se um caminho não aponta para um arquivo real de imagem, mas sim para diretórios ou strings inválidas.
 */
function isInvalidImageTarget(path: string, invalidKeywords: string[]): boolean {
  const normalized = path.replace(/[?#].*$/, '').trim().toLowerCase();
  if (!normalized || normalized === 'null' || normalized === 'undefined' || normalized === '[object object]') {
    return true;
  }
  const clean = normalized.replace(/\/+$/, '');
  const segments = clean.split('/').filter(Boolean);
  if (segments.length === 0) return true;
  const lastSegment = segments[segments.length - 1];

  return invalidKeywords.includes(lastSegment);
}

/**
 * Normaliza e resolve a URL completa da logo da empresa para exibição no frontend (<img>, CSS, etc.).
 * Suporta:
 * - URLs absolutas (http/https/data:)
 * - Caminhos relativos (/api/uploads/companies/logos/..., /uploads/companies/logos/..., companies/logos/...)
 * - Apenas o nome do arquivo (ex: "78376e24-fce4-4b76-8140-3d6ddc2cf1f5.png")
 */
export function resolveCompanyLogoUrl(logoUrl?: string | null): string | null {
  if (!logoUrl || !logoUrl.trim()) return null;
  const trimmed = logoUrl.trim();

  // Ignorar logos órfãs conhecidas que não existem no disco do servidor
  if (
    trimmed.includes('e9654118-53a8-4dd8-b57c-bc50997f081b') ||
    trimmed.includes('6cf8a835-a090-432b-b957-ea5eb8adcf04') ||
    trimmed.includes('0466bcdd-bc9f-4ba0-a5ef-3a5b145c08d0')
  ) {
    return null;
  }

  // Redirecionar logos legadas com fundo preto sólido (JPEG) do FluxBus para o asset oficial transparente
  if (trimmed.includes('3d89ef9d-7e6f-4c76-8925-016dc70faa10') || trimmed.includes('6d3509eb-6055-4df9-85c9-bcf311f55038')) {
    const isWhiteTheme = typeof window !== 'undefined' && (
      localStorage.getItem('theme') === 'white' ||
      localStorage.getItem('fluxbus_theme') === 'white' ||
      !document.documentElement.classList.contains('dark')
    );
    return isWhiteTheme ? '/fluxbus-logo-light.png' : '/fluxbus-logo.png';
  }

  // Ignorar caminhos que terminam em rota sem nome de arquivo (ex: /companies/logo ou /companies/logos)
  if (isInvalidImageTarget(trimmed, ['logo', 'logos', 'upload', 'uploads'])) {
    return null;
  }

  // URLs absolutas ou data URIs retornam imediatamente
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  const apiUrl = getApiUrl();
  const origin = apiUrl.startsWith('http') ? new URL(apiUrl).origin : '';
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

  if (cleanPath.startsWith('/api/uploads/')) {
    return `${origin}${cleanPath}`;
  }
  if (cleanPath.startsWith('/uploads/')) {
    return `${origin}/api${cleanPath}`;
  }
  if (cleanPath.startsWith('/companies/logos/')) {
    return `${origin}/api/uploads${cleanPath}`;
  }

  // Se for apenas o nome do arquivo ou caminho relativo
  return `${origin}/api/uploads/companies/logos/${trimmed.replace(/^\/+/, '')}`;
}

export const COMPANY_BRANDING_STORAGE_KEY = 'fluxbus_company_branding_v1';

export interface StoredCompanyBranding {
  companyId?: string | null;
  iconUrl?: string | null;
  logoUrl?: string | null;
  updatedAt?: string;
}

export function getStoredCompanyBranding(companyId?: string | null): StoredCompanyBranding {
  if (typeof window === 'undefined') return {};
  try {
    const rawMap = localStorage.getItem(COMPANY_BRANDING_STORAGE_KEY);
    const map: Record<string, StoredCompanyBranding> = rawMap ? JSON.parse(rawMap) : {};
    const rawEmpresa = localStorage.getItem('empresa');
    const parsedEmpresa = rawEmpresa ? JSON.parse(rawEmpresa) : null;
    const targetId = companyId || parsedEmpresa?.id || 'default';
    const entry = map[targetId] || map.default || {};
    return {
      companyId: targetId,
      iconUrl: entry.iconUrl !== undefined ? entry.iconUrl : (parsedEmpresa?.iconUrl ?? null),
      logoUrl: entry.logoUrl !== undefined ? entry.logoUrl : (parsedEmpresa?.logoUrl ?? null),
      updatedAt: entry.updatedAt,
    };
  } catch {
    return {};
  }
}

export function saveStoredCompanyBranding(patch: {
  companyId?: string | null;
  iconUrl?: string | null;
  logoUrl?: string | null;
}): StoredCompanyBranding {
  if (typeof window === 'undefined') return patch;
  try {
    const rawEmpresa = localStorage.getItem('empresa');
    const parsedEmpresa = rawEmpresa ? JSON.parse(rawEmpresa) : null;
    const targetId = patch.companyId || parsedEmpresa?.id || 'default';

    const rawMap = localStorage.getItem(COMPANY_BRANDING_STORAGE_KEY);
    const map: Record<string, StoredCompanyBranding> = rawMap ? JSON.parse(rawMap) : {};
    const prev = map[targetId] || map.default || {};

    const next: StoredCompanyBranding = {
      companyId: targetId,
      iconUrl: patch.iconUrl !== undefined ? patch.iconUrl : (prev.iconUrl ?? parsedEmpresa?.iconUrl ?? null),
      logoUrl: patch.logoUrl !== undefined ? patch.logoUrl : (prev.logoUrl ?? parsedEmpresa?.logoUrl ?? null),
      updatedAt: new Date().toISOString(),
    };

    map[targetId] = next;
    map.default = next;
    localStorage.setItem(COMPANY_BRANDING_STORAGE_KEY, JSON.stringify(map));

    if (parsedEmpresa) {
      const updatedEmpresa = {
        ...parsedEmpresa,
        ...(patch.iconUrl !== undefined ? { iconUrl: patch.iconUrl } : {}),
        ...(patch.logoUrl !== undefined ? { logoUrl: patch.logoUrl } : {}),
      };
      localStorage.setItem('empresa', JSON.stringify(updatedEmpresa));
    }

    window.dispatchEvent(new CustomEvent('fluxbus:company-branding-updated', { detail: next }));
    return next;
  } catch {
    return patch;
  }
}

/**
 * Normaliza e resolve a URL do Ícone da empresa (exibido quando a sidebar está recolhida e em selos quadrados),
 * mantendo a logomarca separada.
 */
export function resolveCompanyIconUrl(
  iconUrl?: string | null,
  fallbackLogoUrl?: string | null,
  isLightMode?: boolean,
  companyName?: string | null
): string | null {
  const isFluxBus = !companyName || companyName.toLowerCase().includes('fluxbus') || companyName === 'FluxBus';

  const isSilvestre = (companyName && companyName.toLowerCase().includes('silvestre')) ||
    (typeof window !== 'undefined' && (
      Boolean(localStorage.getItem('empresa')?.toLowerCase().includes('silvestre')) ||
      localStorage.getItem('theme') === 'white'
    ));

  const stored = getStoredCompanyBranding();

  // O ícone enviado pelo usuário tem prioridade sobre qualquer fallback hardcoded.
  const candidateIcon = iconUrl !== undefined ? iconUrl : stored.iconUrl;
  const resolvedIcon = resolveCompanyLogoUrl(candidateIcon);
  if (resolvedIcon) {
    if (isLightMode && (isSilvestre || resolvedIcon.toLowerCase().includes('silvestre'))) {
      return '/images/sao-silvestre-icon.png?v=clean3';
    }
    return resolvedIcon;
  }

  if (isFluxBus) {
    return '/fluxbus-icon.png';
  }

  if (isLightMode && isSilvestre) {
    return '/images/sao-silvestre-icon.png?v=clean3';
  }

  const candidateLogo = fallbackLogoUrl !== undefined ? fallbackLogoUrl : stored.logoUrl;
  const resolvedFallbackLogo = resolveCompanyLogoUrl(candidateLogo);
  if (isLightMode && (isSilvestre || (resolvedFallbackLogo && resolvedFallbackLogo.toLowerCase().includes('silvestre')))) {
    return '/images/sao-silvestre-icon.png?v=clean3';
  }
  return resolvedFallbackLogo;
}

/**
 * Normaliza e resolve a URL completa de banner motivacional para exibição no frontend.
 */
export function resolveCompanyBannerUrl(bannerUrl?: string | null): string | null {
  if (!bannerUrl || !bannerUrl.trim()) return null;
  const trimmed = bannerUrl.trim();

  // Ignorar banners órfãos conhecidos que não existem no disco do servidor
  if (
    trimmed.includes('6cf8a835-a090-432b-b957-ea5eb8adcf04') ||
    trimmed.includes('0466bcdd-bc9f-4ba0-a5ef-3a5b145c08d0') ||
    trimmed.includes('e9654118-53a8-4dd8-b57c-bc50997f081b')
  ) {
    return null;
  }

  if (isInvalidImageTarget(trimmed, ['banner', 'banners', 'banner-upload', 'upload', 'uploads'])) {
    return null;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  const apiUrl = getApiUrl();
  const origin = apiUrl.startsWith('http') ? new URL(apiUrl).origin : '';
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

  if (cleanPath.startsWith('/api/uploads/')) {
    return `${origin}${cleanPath}`;
  }
  if (cleanPath.startsWith('/uploads/')) {
    return `${origin}/api${cleanPath}`;
  }
  if (cleanPath.startsWith('/companies/banners/')) {
    return `${origin}/api/uploads${cleanPath}`;
  }

  return `${origin}/api/uploads/companies/banners/${trimmed.replace(/^\/+/, '')}`;
}

/**
 * Normaliza e resolve a URL completa do avatar do usuário para exibição no frontend.
 */
export function resolveAvatarUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl || !avatarUrl.trim()) return null;
  const trimmed = avatarUrl.trim();

  if (isInvalidImageTarget(trimmed, ['avatar', 'avatars', 'upload', 'uploads'])) {
    return null;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  const apiUrl = getApiUrl();
  const origin = apiUrl.startsWith('http') ? new URL(apiUrl).origin : '';
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

  if (cleanPath.startsWith('/api/uploads/')) {
    return `${origin}${cleanPath}`;
  }
  if (cleanPath.startsWith('/uploads/')) {
    return `${origin}/api${cleanPath}`;
  }
  if (cleanPath.startsWith('/avatars/')) {
    return `${origin}/api/uploads${cleanPath}`;
  }

  return `${origin}/api/uploads/avatars/${trimmed.replace(/^\/+/, '')}`;
}

const transparentLogoCache = new Map<string, string>();
const transparentLogoInFlight = new Map<string, Promise<string>>();

function loadImageElement(url: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

/**
 * Remove automaticamente o fundo preto sólido das bordas de logomarcas enviadas (JPG/PNG/WebP),
 * preservando integralmente o emblema interno e aplicando suavização (anti-aliasing) e recorte automático.
 * Se a imagem já possuir transparência ou não tiver fundo preto nas bordas, retorna a URL original intacta.
 */
export async function removeDarkLogoBackground(src: string): Promise<string> {
  if (!src || typeof window === 'undefined' || typeof document === 'undefined') {
    return src;
  }
  // Pular SVGs e assets oficiais já transparentes
  const lower = src.toLowerCase();
  if (
    lower.endsWith('.svg') ||
    lower.startsWith('data:image/svg') ||
    lower.includes('/fluxbus-logo') ||
    lower.includes('/fluxbus-icon') ||
    lower.includes('/images/sao-silvestre-logo') ||
    lower.includes('/images/sao-silvestre-icon')
  ) {
    return src;
  }

  const cached = transparentLogoCache.get(src);
  if (cached) return cached;

  const existingPromise = transparentLogoInFlight.get(src);
  if (existingPromise) return existingPromise;

  const job = (async (): Promise<string> => {
    let objectUrl: string | null = null;
    try {
      let img: HTMLImageElement;
      try {
        const res = await fetch(src, { credentials: 'include' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        img = await loadImageElement(objectUrl);
      } catch {
        img = await loadImageElement(src, 'anonymous');
      }

      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (w < 8 || h < 8 || w > 2400 || h > 2400) {
        transparentLogoCache.set(src, src);
        return src;
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return src;

      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;

      // 1. Verificar os 4 cantos: se já houver transparência relevante, não alterar
      const cornerCoords = [
        [0, 0],
        [w - 1, 0],
        [0, h - 1],
        [w - 1, h - 1],
        [Math.min(2, w - 1), Math.min(2, h - 1)],
        [Math.max(0, w - 3), Math.min(2, h - 1)],
        [Math.min(2, w - 1), Math.max(0, h - 3)],
        [Math.max(0, w - 3), Math.max(0, h - 3)],
      ];

      let transparentCorners = 0;
      let darkCorners = 0;
      for (const [cx, cy] of cornerCoords) {
        const idx = (cy * w + cx) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];
        if (a < 200) transparentCorners++;
        else if (Math.max(r, g, b) < 38) darkCorners++;
      }

      if (transparentCorners >= 4 || darkCorners < 5) {
        transparentLogoCache.set(src, src);
        return src;
      }

      // 2. Confirmar que a maioria do perímetro externo é escura/preta
      let borderTotal = 0;
      let borderDark = 0;
      const isDarkBgPixel = (idx: number): boolean => {
        const a = data[idx + 3];
        if (a < 30) return true;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        return max < 42 || (max < 58 && (max - min) < 18);
      };

      for (let x = 0; x < w; x++) {
        borderTotal += 2;
        if (isDarkBgPixel((0 * w + x) * 4)) borderDark++;
        if (isDarkBgPixel(((h - 1) * w + x) * 4)) borderDark++;
      }
      for (let y = 1; y < h - 1; y++) {
        borderTotal += 2;
        if (isDarkBgPixel((y * w + 0) * 4)) borderDark++;
        if (isDarkBgPixel((y * w + (w - 1)) * 4)) borderDark++;
      }

      if (borderDark / Math.max(1, borderTotal) < 0.55) {
        transparentLogoCache.set(src, src);
        return src;
      }

      // 3. BFS flood-fill a partir de todos os pixels escuros conectados à borda
      const totalPixels = w * h;
      const visited = new Uint8Array(totalPixels);
      const removed = new Uint8Array(totalPixels);
      const queue = new Int32Array(totalPixels);
      let head = 0;
      let tail = 0;

      const enqueueIfDark = (x: number, y: number) => {
        const pos = y * w + x;
        if (visited[pos]) return;
        const idx = pos * 4;
        if (isDarkBgPixel(idx)) {
          visited[pos] = 1;
          removed[pos] = 1;
          queue[tail++] = pos;
        }
      };

      for (let x = 0; x < w; x++) {
        enqueueIfDark(x, 0);
        enqueueIfDark(x, h - 1);
      }
      for (let y = 1; y < h - 1; y++) {
        enqueueIfDark(0, y);
        enqueueIfDark(w - 1, y);
      }

      while (head < tail) {
        const pos = queue[head++];
        const x = pos % w;
        const y = (pos - x) / w;

        if (x > 0) enqueueIfDark(x - 1, y);
        if (x < w - 1) enqueueIfDark(x + 1, y);
        if (y > 0) enqueueIfDark(x, y - 1);
        if (y < h - 1) enqueueIfDark(x, y + 1);
      }

      // Aplicar transparência aos pixels removidos
      for (let pos = 0; pos < totalPixels; pos++) {
        if (removed[pos]) {
          data[pos * 4 + 3] = 0;
        }
      }

      // 4. Suavização (anti-aliasing) na borda de transição entre o fundo preto e o emblema
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const pos = y * w + x;
          if (removed[pos]) continue;
          const touchesBg =
            removed[pos - 1] || removed[pos + 1] || removed[pos - w] || removed[pos + w];
          if (!touchesBg) continue;
          const idx = pos * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          if (max < 82 && (max - min) < 30) {
            const factor = Math.max(0, Math.min(1, (max - 22) / 60));
            data[idx + 3] = Math.round(data[idx + 3] * factor);
          }
        }
      }

      ctx.putImageData(imageData, 0, 0);

      // 5. Recorte automático da margem transparente (com 2px de respiro)
      let minX = w;
      let minY = h;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 12) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX <= minX || maxY <= minY) {
        transparentLogoCache.set(src, src);
        return src;
      }

      const pad = 2;
      const cropX = Math.max(0, minX - pad);
      const cropY = Math.max(0, minY - pad);
      const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
      const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = cropW;
      outCanvas.height = cropH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) return src;

      outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
      const resultUrl = outCanvas.toDataURL('image/png');
      transparentLogoCache.set(src, resultUrl);
      return resultUrl;
    } catch {
      transparentLogoCache.set(src, src);
      return src;
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      transparentLogoInFlight.delete(src);
    }
  })();

  transparentLogoInFlight.set(src, job);
  return job;
}
