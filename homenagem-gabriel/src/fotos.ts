import type { FotoId } from './timeline.ts';

/** Dimensões em pixels das fotos originais (sem rotação EXIF). */
export const DIMENSOES: Record<FotoId, { w: number; h: number }> = {
  '18022': { w: 1536, h: 1152 },
  '18049': { w: 1536, h: 1152 },
  '18050': { w: 1536, h: 1152 },
  '18052': { w: 1536, h: 1152 },
  '18059': { w: 1536, h: 1152 },
  '18064': { w: 1152, h: 1536 },
  '18072': { w: 1152, h: 1536 },
  '18083': { w: 1152, h: 1536 },
  '18090': { w: 1536, h: 1152 },
  '18572': { w: 1536, h: 1152 },
  '18574': { w: 1536, h: 1152 },
  '18576': { w: 1536, h: 1152 },
  '18578': { w: 1152, h: 1536 },
  '18580': { w: 1152, h: 1536 },
  '18582': { w: 1536, h: 1023 },
  '18584': { w: 1536, h: 1023 },
  '19085': { w: 864, h: 1536 },
};

export const caminhoFoto = (id: FotoId): string => `midia/fotos/${id}.jpg`;
