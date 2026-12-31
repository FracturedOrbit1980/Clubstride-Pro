export type CardTier = 'bronze' | 'silver' | 'gold' | 'special';

export interface CardPalette {
  tier: CardTier;
  label: string;
  deep: string;
  mid: string;
  bright: string;
  ink: string;
  muted: string;
  rim: string;
  ribbon: string;
  ribbonInk: string;
  holo: number;
}

/** Bronze, silver and gold follow the usual card bands. 85 and above is the Clubstride special. */
export function cardTier(overall: number | null): CardTier {
  if (overall === null || overall < 65) return 'bronze';
  if (overall < 75) return 'silver';
  if (overall < 85) return 'gold';
  return 'special';
}

export const CARD_PALETTES: Record<CardTier, CardPalette> = {
  bronze: {
    tier: 'bronze',
    label: 'Bronze',
    deep: '#4A2A16',
    mid: '#A86A38',
    bright: '#F0D2A4',
    ink: '#2A160C',
    muted: '#5C3A24',
    rim: '#E8C49A',
    ribbon: '#3A2214',
    ribbonInk: '#F6E6D0',
    holo: 0.22,
  },
  silver: {
    tier: 'silver',
    label: 'Silver',
    deep: '#3E4754',
    mid: '#AEB8C4',
    bright: '#F4F7FB',
    ink: '#1A2230',
    muted: '#3E4A5C',
    rim: '#F7FBFF',
    ribbon: '#243044',
    ribbonInk: '#F4F7FB',
    holo: 0.28,
  },
  gold: {
    tier: 'gold',
    label: 'Gold',
    deep: '#6A4A12',
    mid: '#D4AF4A',
    bright: '#FFF3C4',
    ink: '#2A1C08',
    muted: '#5C4314',
    rim: '#FFF6D2',
    ribbon: '#3A2A0C',
    ribbonInk: '#FFF6D2',
    holo: 0.34,
  },
  special: {
    tier: 'special',
    label: 'Clubstride',
    deep: '#071226',
    mid: '#1B4C86',
    bright: '#C8F230',
    ink: '#FFFFFF',
    muted: '#D5E4FF',
    rim: '#C8F230',
    ribbon: '#0A1630',
    ribbonInk: '#C8F230',
    holo: 0.62,
  },
};

export function cardPalette(overall: number | null): CardPalette {
  return CARD_PALETTES[cardTier(overall)];
}

export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255,
  ];
}
