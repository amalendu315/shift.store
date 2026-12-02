import type { CSSProperties } from "react";

type Palette = CSSProperties & {
  "--pdp-ink": string;
  "--pdp-accent": string;
  "--pdp-accent-soft": string;
  "--pdp-image-bg": string;
  "--pdp-reviews-bg": string;
  "--pdp-related-bg": string;
  "--pdp-title-font": string;
};

const serif = '"Cormorant Garamond", Georgia, serif';
const sans = '"Plus Jakarta Sans Variable", sans-serif';

export function productPalette(category: string): Palette {
  const value = category.toLowerCase();
  if (/shoe|footwear|sport|fitness|active/.test(value))
    return {
      "--pdp-ink": "#143756",
      "--pdp-accent": "#e8582d",
      "--pdp-accent-soft": "#ffe3d7",
      "--pdp-image-bg": "#eaf3ff",
      "--pdp-reviews-bg": "#fff0e7",
      "--pdp-related-bg": "#eaf3ff",
      "--pdp-title-font": sans,
    };
  if (/electronic|gadget|tech|mobile|computer/.test(value))
    return {
      "--pdp-ink": "#1b2d68",
      "--pdp-accent": "#3c61dd",
      "--pdp-accent-soft": "#e5eaff",
      "--pdp-image-bg": "#edf1ff",
      "--pdp-reviews-bg": "#f1f3ff",
      "--pdp-related-bg": "#e9eeff",
      "--pdp-title-font": sans,
    };
  if (/beauty|skin|wellness|personal care/.test(value))
    return {
      "--pdp-ink": "#5b263e",
      "--pdp-accent": "#c34873",
      "--pdp-accent-soft": "#ffe5ee",
      "--pdp-image-bg": "#fff0f3",
      "--pdp-reviews-bg": "#fff0f3",
      "--pdp-related-bg": "#f9eaf0",
      "--pdp-title-font": serif,
    };
  if (/fashion|clothing|apparel|jewel|accessor/.test(value))
    return {
      "--pdp-ink": "#442754",
      "--pdp-accent": "#8f4faf",
      "--pdp-accent-soft": "#f1e1fa",
      "--pdp-image-bg": "#f5edfa",
      "--pdp-reviews-bg": "#f9effc",
      "--pdp-related-bg": "#f0e7f7",
      "--pdp-title-font": serif,
    };
  if (/garden|plant|outdoor/.test(value))
    return {
      "--pdp-ink": "#21422d",
      "--pdp-accent": "#468a3e",
      "--pdp-accent-soft": "#e1f3ce",
      "--pdp-image-bg": "#edf7e5",
      "--pdp-reviews-bg": "#f2f8e7",
      "--pdp-related-bg": "#e8f4dd",
      "--pdp-title-font": serif,
    };
  if (/gift|seasonal|festive/.test(value))
    return {
      "--pdp-ink": "#5d2940",
      "--pdp-accent": "#c34d59",
      "--pdp-accent-soft": "#ffe4df",
      "--pdp-image-bg": "#fff0e7",
      "--pdp-reviews-bg": "#fff2e7",
      "--pdp-related-bg": "#f9e9e7",
      "--pdp-title-font": serif,
    };
  if (/light|lamp/.test(value))
    return {
      "--pdp-ink": "#49304d",
      "--pdp-accent": "#ac6d2c",
      "--pdp-accent-soft": "#ffebcb",
      "--pdp-image-bg": "#fff6e8",
      "--pdp-reviews-bg": "#fff3e3",
      "--pdp-related-bg": "#f5ecf6",
      "--pdp-title-font": serif,
    };
  if (/everyday|essential|aroma/.test(value))
    return {
      "--pdp-ink": "#1d4552",
      "--pdp-accent": "#277e8e",
      "--pdp-accent-soft": "#d7f0f1",
      "--pdp-image-bg": "#e7f5f4",
      "--pdp-reviews-bg": "#eaf7f6",
      "--pdp-related-bg": "#e3f1f3",
      "--pdp-title-font": sans,
    };
  if (/home.*living|furniture|interior/.test(value))
    return {
      "--pdp-ink": "#54392f",
      "--pdp-accent": "#ae5d3a",
      "--pdp-accent-soft": "#ffe1c8",
      "--pdp-image-bg": "#fbede4",
      "--pdp-reviews-bg": "#fff1e8",
      "--pdp-related-bg": "#f8ece5",
      "--pdp-title-font": serif,
    };
  if (/home|decor|décor/.test(value))
    return {
    "--pdp-ink": "#17383b",
    "--pdp-accent": "#d45c31",
    "--pdp-accent-soft": "#ffe2aa",
    "--pdp-image-bg": "#fff2df",
    "--pdp-reviews-bg": "#fff5e7",
    "--pdp-related-bg": "#eaf4f0",
    "--pdp-title-font": serif,
  };
  const shade = [...value].reduce(
    (total, letter) => (total * 31 + letter.charCodeAt(0)) % 360,
    7,
  );
  return {
    "--pdp-ink": `hsl(${shade} 34% 23%)`,
    "--pdp-accent": `hsl(${shade} 58% 42%)`,
    "--pdp-accent-soft": `hsl(${shade} 82% 88%)`,
    "--pdp-image-bg": `hsl(${shade} 78% 95%)`,
    "--pdp-reviews-bg": `hsl(${shade} 76% 96%)`,
    "--pdp-related-bg": `hsl(${shade} 62% 92%)`,
    "--pdp-title-font": serif,
  };
}
