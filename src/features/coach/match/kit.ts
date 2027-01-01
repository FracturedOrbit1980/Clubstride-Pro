export interface KitColors {
  primary: string;
  secondary: string;
  goalkeeper: string;
}

export const DEFAULT_KIT: KitColors = {
  primary: '#0A1630',
  secondary: '#22D3EE',
  goalkeeper: '#C8F230',
};

export const KIT_STORE_KEY = 'cs.kit.v1';

export function readKit(raw: string | null): KitColors {
  if (!raw) return DEFAULT_KIT;
  try {
    const parsed = JSON.parse(raw) as Partial<KitColors>;
    return {
      primary: typeof parsed.primary === 'string' ? parsed.primary : DEFAULT_KIT.primary,
      secondary: typeof parsed.secondary === 'string' ? parsed.secondary : DEFAULT_KIT.secondary,
      goalkeeper: typeof parsed.goalkeeper === 'string' ? parsed.goalkeeper : DEFAULT_KIT.goalkeeper,
    };
  } catch {
    return DEFAULT_KIT;
  }
}
