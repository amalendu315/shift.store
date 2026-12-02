import { useEffect } from "react";
import { api } from "./lib";
export function Seo({ route }: { route: string }) {
  useEffect(() => {
    let active = true;
    api("/seo?path=" + encodeURIComponent(route))
      .then((s) => {
        if (!active) return;
        document.title = s.title;
        const meta = (attr: string, key: string, value: string) => {
          let el = document.head.querySelector(
            `meta[${attr}="${key}"]`,
          ) as HTMLMetaElement;
          if (!el) {
            el = document.createElement("meta");
            el.setAttribute(attr, key);
            document.head.appendChild(el);
          }
          el.content = value;
        };
        meta("name", "description", s.description);
        meta("name", "robots", s.robots);
        meta("property", "og:title", s.title);
        meta("property", "og:description", s.description);
        meta("property", "og:url", s.canonical);
        meta("property", "og:image", s.image);
        let link = document.head.querySelector(
          'link[rel="canonical"]',
        ) as HTMLLinkElement;
        if (s.canonical) {
          if (!link) {
            link = document.createElement("link");
            link.rel = "canonical";
            document.head.appendChild(link);
          }
          link.href = s.canonical;
        } else link?.remove();
        let schema = document.getElementById("store-schema");
        if (!schema) {
          schema = document.createElement("script");
          schema.id = "store-schema";
          schema.setAttribute("type", "application/ld+json");
          document.head.appendChild(schema);
        }
        schema.textContent = JSON.stringify(s.json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [route]);
  return null;
}
