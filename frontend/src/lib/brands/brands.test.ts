import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { brandOf, BRANDS } from './brands';

const LOGOS_DIRECTORY = resolve(process.cwd(), 'src/lib/brands/logos');
const GLOBALS_CSS = readFileSync(resolve(process.cwd(), 'src/styles/globals.css'), 'utf-8');
// Abaixo disso a faixa some no card; ela é decorativa, então não precisa dos 3:1 de um controle.
const STRIPE_MINIMUM_RATIO = 1.5;

function cardColorOf(selector: string): string {
  const block = GLOBALS_CSS.slice(GLOBALS_CSS.indexOf(`${selector} {`));
  const match = /--card:\s*(#[0-9a-fA-F]{6});/.exec(block);
  if (!match?.[1]) throw new Error(`Token --card ausente em ${selector}`);
  return match[1];
}

function luminanceOf(hexColor: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hexColor.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (red ?? 0) + 0.7152 * (green ?? 0) + 0.0722 * (blue ?? 0);
}

function contrastOf(first: string, second: string): number {
  const [lighter, darker] = [luminanceOf(first), luminanceOf(second)].sort((a, b) => b - a);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

const BANK_COLORS = Object.entries(BRANDS).flatMap(([id, { color }]) =>
  color === undefined ? [] : [{ id, color }],
);

describe('BRANDS', () => {
  it('should_have_one_logo_file_per_brand_and_no_extra_file', () => {
    // Arrange
    const files = readdirSync(LOGOS_DIRECTORY).sort();
    // Act
    const expectedFiles = Object.keys(BRANDS)
      .map((id) => `${id}.svg`)
      .sort();
    // Assert
    expect(files).toEqual(expectedFiles);
  });

  it.each(BANK_COLORS)('should_keep_the_$id_stripe_visible_on_the_light_card', ({ color }) => {
    // Act
    const ratio = contrastOf(color, cardColorOf(':root'));
    // Assert
    expect(ratio).toBeGreaterThanOrEqual(STRIPE_MINIMUM_RATIO);
  });

  it.each(BANK_COLORS)('should_keep_the_$id_stripe_visible_on_the_dark_card', ({ color }) => {
    // Act
    const ratio = contrastOf(color, cardColorOf('.dark'));
    // Assert
    expect(ratio).toBeGreaterThanOrEqual(STRIPE_MINIMUM_RATIO);
  });
});

describe('brandOf', () => {
  it('should_return_the_brand_when_the_id_is_known', () => {
    // Act
    const brand = brandOf('spotify');
    // Assert
    expect(brand?.name).toBe('Spotify');
  });

  it('should_return_null_when_the_front_does_not_know_the_id', () => {
    // Act
    const brand = brandOf('nova-marca');
    // Assert
    expect(brand).toBeNull();
  });

  it('should_return_null_when_there_is_no_brand', () => {
    // Act
    const brand = brandOf(null);
    // Assert
    expect(brand).toBeNull();
  });
});
