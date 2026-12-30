export type LayoutKind = 'phone' | 'tablet' | 'desktop';

export interface AppLayout {
  width: number;
  height: number;
  kind: LayoutKind;
  phone: boolean;
  tablet: boolean;
  desktop: boolean;
  landscape: boolean;
  split: boolean;
  sideNav: boolean;
  contentMax: number;
  gutter: number;
}

export const PHONE_MAX = 599;
export const TABLET_MAX = 1023;
export const SPLIT_AT = 800;
export const DESKTOP_AT = 1024;
export const CONTENT_MAX = 1180;

export function layoutFromSize(width: number, height: number): AppLayout {
  const phone = width <= PHONE_MAX;
  const desktop = width >= DESKTOP_AT;
  const tablet = !phone && !desktop;
  return {
    width,
    height,
    kind: phone ? 'phone' : desktop ? 'desktop' : 'tablet',
    phone,
    tablet,
    desktop,
    landscape: width > height,
    split: width >= SPLIT_AT,
    sideNav: desktop,
    contentMax: desktop ? CONTENT_MAX : tablet ? 920 : width,
    gutter: phone ? 12 : 20,
  };
}
