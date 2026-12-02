import type { ImgHTMLAttributes } from "react";
// Built-in photography has generated, correctly sized WebP variants.
export function StoreImage({
  src,
  sizes = "(max-width: 600px) 50vw, 320px",
  loading = "lazy",
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  const local =
    typeof src === "string" &&
    /^\/images\/(interior|living|vases|lamp|plants|art|festive|aroma)\.jpg$/.test(
      src,
    );
  return (
    <img
      {...props}
      src={local ? src!.replace(".jpg", "-960.webp") : src}
      srcSet={
        local
          ? `${src!.replace(".jpg", "-480.webp")} 480w, ${src!.replace(".jpg", "-960.webp")} 960w`
          : undefined
      }
      sizes={local ? sizes : undefined}
      loading={loading}
      decoding="async"
    />
  );
}
