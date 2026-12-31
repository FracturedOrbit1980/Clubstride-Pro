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
    deep: '#8A5530',
    mid: '#C4895A',
    bright: '#F0D2B0',
    ink: '#3A2214',
    muted: '#5C3A24',
    rim: '#F3D7B8',
    ribbon: '#C4895A',
    ribbonInk: '#3A2214',
    holo: 0.16,
  },
  silver: {
    tier: 'silver',
    label: 'Silver',
    deep: '#8E99A6',
    mid: '#C5CDD6',
    bright: '#F4F7FB',
    ink: '#243044',
    muted: '#3E4A5C',
    rim: '#FFFFFF',
    ribbon: '#C5CDD6',
    ribbonInk: '#243044',
    holo: 0.2,
  },
  gold: {
    tier: 'gold',
    label: 'Gold',
    deep: '#B8892A',
    mid: '#E0C15A',
    bright: '#FFF4C8',
    ink: '#3A2A08',
    muted: '#5C4314',
    rim: '#FFF8DC',
    ribbon: '#E0C15A',
    ribbonInk: '#3A2A08',
    holo: 0.28,
  },
  special: {
    tier: 'special',
    label: 'Clubstride',
    deep: '#071226',
    mid: '#1B4C86',
    bright: '#22D3EE',
    ink: '#FFFFFF',
    muted: '#D5E4FF',
    rim: '#C8F230',
    ribbon: '#0A1630',
    ribbonInk: '#C8F230',
    holo: 0.55,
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
