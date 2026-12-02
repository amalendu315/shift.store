import { Seo } from "./seo";
import { lazy, Suspense, useEffect, useState } from "react";
const Admin = lazy(() => import("./admin"));
import Storefront from "./storefront";
export default function App() {
  const [route, setRoute] = useState(location.pathname + location.search);
  useEffect(() => {
    const listener = () => setRoute(location.pathname + location.search);
    addEventListener("popstate", listener);
    return () => removeEventListener("popstate", listener);
  }, []);
  return (
    <>
      <Seo route={route} />
      {location.pathname.startsWith("/admin") ? (
        <Suspense fallback={<p className="loading">Loading workspace…</p>}>
          <Admin path={location.pathname} />
        </Suspense>
      ) : (
        <Storefront
          key={route.startsWith("/demo") ? "demo" : "live"}
          route={route}
        />
      )}
    </>
  );
}
