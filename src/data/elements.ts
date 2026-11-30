import type { Element } from '../skills/rules/skillTypes';

/**
 * Three shades per element: `main` for effects and tick numbers, `light` / `dark` for
 * highlights, tints and outlines. 24-bit RGB.
 */
export interface ElementColors {
  readonly main: number;
  readonly light: number;
  readonly dark: number;
}

/** The colour of each RO element (docs/design-numbers.md section 13). Fire is today's fireball orange. */
export const ELEMENT_PALETTE: Readonly<Record<Element, ElementColors>> = {
  neutral: { main: 0xd8d8d8, light: 0xffffff, dark: 0x8a8a8a },
  fire: { main: 0xff8a2a, light: 0xffe066, dark: 0xc8402c },
  water: { main: 0x5aa8ff, light: 0xbfe6ff, dark: 0x2a5a9a },
  wind: { main: 0xf2e85a, light: 0xfffbd0, dark: 0xa89a2a },
  earth: { main: 0xa0703a, light: 0xd2a868, dark: 0x5a3a1a },
  holy: { main: 0xffe9a0, light: 0xfffbe8, dark: 0xc8a040 },
  shadow: { main: 0x6a3a8a, light: 0x9a7ab8, dark: 0x4a3a5a },
  ghost: { main: 0xc8b8ff, light: 0xeee8ff, dark: 0x7a6aa8 },
  poison: { main: 0x8fd14f, light: 0xd0f0a0, dark: 0x6a3a7a },
};
