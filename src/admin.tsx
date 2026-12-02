import { ProductGallery, ProductPresentation } from "./product-presentation";
import { relatedProducts } from "./product-recommendations";
import { productPalette } from "./product-palette";
import { informationPages, informationPage } from "../shared/information-pages";
import { DescriptionSectionsEditor } from "./description-sections";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Settings as SettingsIcon,
  MessageSquare,
  ArrowUpRight,
  Plus,
  LogOut,
  Search,
  ArrowRight,
  X,
  Check,
  CreditCard,
  Menu,
  ChevronRight,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  api,
  money,
  navigate,
  write,
  type Product,
  type Order,
  type Settings,
} from "./lib";
import { Brand, Link, Modal, Empty, ErrorBox } from "./ui";
interface AdminData {
  products: Product[];
  orders: Order[];
  settings: Settings;
  mail: { configured: boolean; pending: number; failed: number; sent: number };
  providers: { id: string; label: string }[];
  messages: {
    id: string;
    name: string;
    email: string;
    message: string;
    created_at: string;
  }[];
}
const sections = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, path: "/admin" },
  { id: "products", label: "Products", icon: Package, path: "/admin/products" },
  { id: "orders", label: "Orders", icon: ShoppingBag, path: "/admin/orders" },
  {
    id: "messages",
    label: "Inbox",
    icon: MessageSquare,
    path: "/admin/messages",
  },
  {
    id: "settings",
    label: "Settings",
    icon: SettingsIcon,
    path: "/admin/settings",
  },
];
export default function Admin({ path }: { path: string }) {
  const [auth, setAuth] = useState<boolean | null>(null),
    [data, setData] = useState<AdminData | null>(null),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [selected, setSelected] = useState<Order | null>(null),
    [deleting, setDeleting] = useState<Product | null>(null),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [menu, setMenu] = useState(false),
    [busy, setBusy] = useState(false);
  const active =
    sections.find((s) => s.path === path) ||
    sections.find((s) => s.id === "products")!;
  const productRoute = path.match(/^\/admin\/products\/([^/]+)(?:\/(edit))?$/);
  const productId = productRoute?.[1] === "new" ? null : productRoute?.[1];
  const routedProduct = productId
    ? data?.products.find((p) => p.id === productId)
    : null;
  const editingProduct =
    productRoute?.[1] === "new" || productRoute?.[2] === "edit";
  const load = async () => {
    try {
      setData(await api<AdminData>("/admin/data"));
      setAuth(true);
      setError("");
    } catch (e: any) {
      if (e.status === 401) setAuth(false);
      else setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    setSearch("");
    setFilter("all");
    setMenu(false);
  }, [path]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  const saved = async (message: string) => {
    await load();
    setToast(message);
  };
  if (auth === false)
    return (
      <Login
        onLogin={() => {
          load();
          navigate("/admin");
        }}
      />
    );
  if (!data)
    return (
      <div className="loading">
        <Brand admin />
        <p>{error || "Opening your workspace…"}</p>
        {error && (
          <button className="btn" onClick={load}>
            Try again
          </button>
        )}
      </div>
    );
  const revenue = data.orders
      .filter((o) => o.payment_status === "PAID")
      .reduce((n, o) => n + o.total, 0),
    pending = data.orders.filter((o) =>
      ["NEW", "CONFIRMED"].includes(o.status),
    ),
    published = data.products.filter((p) => p.published),
    low = data.products.filter((p) => p.stock <= 5);
  const products = data.products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "all" ||
        (filter === "live"
          ? p.published
          : filter === "draft"
            ? !p.published
            : p.stock <= 5)),
  );
  const orders = data.orders.filter(
    (o) =>
      `${o.number} ${o.customer} ${o.phone}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "all" || o.status === filter),
  );
  return (
    <div className="admin-shell">
      <aside className={"sidebar " + (menu ? "visible" : "")}>
        <Brand admin />
        <div className="workspace-label">
          <span className="workspace-avatar">S</span>
          <div>
            <strong>Store workspace</strong>
            <small>Administrator</small>
          </div>
          <span className="status-dot" />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {sections.map((s) => (
            <Link
              key={s.id}
              to={s.path}
              className={active.id === s.id ? "active" : ""}
            >
              <s.icon size={18} />
              {s.label}
              {s.id === "orders" && pending.length > 0 && (
                <b>{pending.length}</b>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="store-status">
            <span className="status-dot" />
            <div>
              <strong>Your store is ready</strong>
              <p>
                {published.length
                  ? `${published.length} products published`
                  : "Add your first product to begin"}
              </p>
            </div>
          </div>
          <Link to="/" className="view-store">
            Visit storefront <ArrowUpRight size={16} />
          </Link>
          <button
            className="logout"
            onClick={async () => {
              try {
                await api("/admin/logout", write("POST"));
                setAuth(false);
                setData(null);
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-header">
          <div>
            <button
              className="icon-btn mobile-menu"
              aria-label="Toggle admin menu"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <strong>{active.label}</strong>
          </div>
          <div>
            <span className="admin-header-note">
              Let’s make a little shift.
            </span>
            <span className="avatar">AD</span>
          </div>
        </header>
        <main className="admin-content">
          <ErrorBox error={error} />
          <div className="admin-title">
            <div>
              <div className="eyebrow">
                {productRoute ? "YOUR COLLECTION" : "YOUR STORE, AT A GLANCE"}
              </div>
              <h1>
                {productRoute
                  ? editingProduct
                    ? productRoute[1] === "new"
                      ? "Add a product."
                      : "Edit product."
                    : routedProduct?.name || "Product not found."
                  : active.id === "overview"
                    ? "A fresh perspective."
                    : active.label + "."}
              </h1>
              <p>
                {productRoute
                  ? editingProduct
                    ? "Edit each detail where customers will see it."
                    : "Review this product as customers will see it."
                  : active.id === "overview"
                    ? "A little clarity for your everyday operations."
                    : active.id === "products"
                      ? "Good objects start here. Build and manage your collection."
                      : active.id === "orders"
                        ? "Every order, from first click to doorstep."
                        : active.id === "messages"
                          ? "A direct line to the people behind your orders."
                          : "The details that make this store yours."}
              </p>
            </div>
            {!productRoute && ["overview", "products"].includes(active.id) && (
              <button
                className="btn"
                onClick={() => navigate("/admin/products/new")}
              >
                <Plus size={17} /> Add product
              </button>
            )}
          </div>
          {productRoute ? (
            editingProduct ? (
              productRoute[1] === "new" || routedProduct ? (
                <ProductEditor
                  key={path}
                  product={routedProduct || null}
                  products={data.products}
                  settings={data.settings}
                  onClose={() => navigate("/admin/products")}
                  onSave={async (id) => {
                    await saved(
                      "Product saved. Your collection is up to date.",
                    );
                    navigate("/admin/products/" + id);
                  }}
                />
              ) : (
                <Empty
                  title="Product not found"
                  description="This product may have been deleted."
                />
              )
            ) : routedProduct ? (
              <div className="admin-product-details">
                <div className="admin-product-bar">
                  <div>
                    <span className="badge">
                      {routedProduct.published ? "Published" : "Draft"}
                    </span>{" "}
                    <span className="badge">
                      {routedProduct.featured ? "Featured" : "Standard"}
                    </span>{" "}
                    <span className="badge">
                      {routedProduct.is_sample ? "Sample only" : "For sale"}
                    </span>
                    <p>
                      {routedProduct.stock} in stock · SEO{" "}
                      {routedProduct.seo_title && routedProduct.seo_description
                        ? "complete"
                        : "uses defaults"}
                    </p>
                  </div>
                  <div>
                    <button
                      className="btn secondary"
                      onClick={() => navigate(path + "/edit")}
                    >
                      <Pencil size={16} /> Edit product
                    </button>
                    <button
                      className="btn danger"
                      onClick={() => setDeleting(routedProduct)}
                    >
                      <Trash2 size={16} /> Delete
                    </button>
                  </div>
                </div>
                <ProductPresentation
                  key={routedProduct.id}
                  product={routedProduct}
                  settings={data.settings}
                  mode="details"
                  related={relatedProducts(routedProduct, data.products)}
                />
              </div>
            ) : (
              <Empty
                title="Product not found"
                description="This product may have been deleted."
              />
            )
          ) : null}
          {!productRoute && active.id === "overview" && (
            <>
              <div className="stats-grid">
                <Stat
                  label="Collected revenue"
                  value={money(revenue)}
                  caption="Paid orders only"
                  icon={<span>₹</span>}
                />
                <Stat
                  label="Total orders"
                  value={String(data.orders.length)}
                  caption={`${pending.length} awaiting fulfillment`}
                  icon={<ShoppingBag size={18} />}
                />
                <Stat
                  label="Live products"
                  value={String(published.length)}
                  caption={`${data.products.length - published.length} saved as drafts`}
                  icon={<Package size={18} />}
                />
                <Stat
                  label="Low stock"
                  value={String(low.length)}
                  caption="5 or fewer units remaining"
                  icon={<LayoutDashboard size={18} />}
                />
              </div>
              {!data.products.length && (
                <div className="welcome-card">
                  <div className="welcome-number">01</div>
                  <div>
                    <span className="eyebrow">
                      YOUR NEXT CHAPTER STARTS HERE
                    </span>
                    <h2>Make room for your first good thing.</h2>
                    <p>
                      Your store is a blank canvas. Add a product, set its
                      price, and make it yours.
                    </p>
                    <button
                      className="text-button"
                      onClick={() => navigate("/admin/products/new")}
                    >
                      Create your first product <ArrowRight size={17} />
                    </button>
                  </div>
                  <div className="welcome-art">
                    <Package size={74} strokeWidth={0.7} />
                    <span>
                      YOUR COLLECTION
                      <br />
                      STARTS WITH ONE.
                    </span>
                  </div>
                </div>
              )}
              <div className="dashboard-grid">
                <section className="panel">
                  <div className="panel-header">
                    <h2>Recent orders</h2>
                    <Link to="/admin/orders" className="text-button">
                      View all <ArrowUpRight size={15} />
                    </Link>
                  </div>
                  {data.orders.length ? (
                    <OrderTable
                      orders={data.orders.slice(0, 5)}
                      open={setSelected}
                    />
                  ) : (
                    <Empty
                      title="The first of many."
                      description="Orders will appear here as soon as someone finds their next favorite."
                    />
                  )}
                </section>
                <section className="panel setup-panel">
                  <div className="panel-header">
                    <h2>Your launch checklist</h2>
                    <span className="muted">
                      {
                        [
                          data.products.length > 0,
                          published.length > 0,
                          !!data.settings.email,
                          data.settings.codEnabled ||
                            !!data.settings.paymentProvider,
                        ].filter(Boolean).length
                      }
                      /4
                    </span>
                  </div>
                  {[
                    {
                      title: "Add your first product",
                      sub: "Give your collection a starting point",
                      done: data.products.length > 0,
                      path: "/admin/products",
                    },
                    {
                      title: "Publish your collection",
                      sub: "Make your products visible in the store",
                      done: published.length > 0,
                      path: "/admin/products",
                    },
                    {
                      title: "Add your contact details",
                      sub: "Let customers know how to reach you",
                      done: !!data.settings.email,
                      path: "/admin/settings",
                    },
                    {
                      title: "Set up a payment method",
                      sub: "COD is ready. Add a gateway anytime.",
                      done:
                        data.settings.codEnabled ||
                        !!data.settings.paymentProvider,
                      path: "/admin/settings",
                    },
                  ].map((c, i) => (
                    <Link key={c.title} to={c.path} className="checklist-item">
                      <span
                        className={
                          c.done ? "check-circle done" : "check-circle"
                        }
                      >
                        {c.done ? <Check size={14} /> : i + 1}
                      </span>
                      <div>
                        <strong>{c.title}</strong>
                        <small>{c.sub}</small>
                      </div>
                      <ChevronRight size={15} />
                    </Link>
                  ))}
                </section>
              </div>
            </>
          )}
          {!productRoute && active.id === "products" && (
            <section className="panel">
              <div className="table-toolbar">
                <div className="filter-tabs">
                  {[
                    ["all", "All products"],
                    ["live", "Published"],
                    ["draft", "Drafts"],
                    ["low", "Low stock"],
                  ].map(([key, label]) => (
                    <button
                      className={filter === key ? "active" : ""}
                      key={key}
                      onClick={() => setFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <SearchField
                  value={search}
                  set={setSearch}
                  placeholder="Search products…"
                />
              </div>
              {products.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Status</th>
                        <th>Inventory</th>
                        <th>Price</th>
                        <th>Category</th>
                        <th>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <button
                              className="table-product"
                              onClick={() =>
                                navigate("/admin/products/" + p.id)
                              }
                            >
                              <span className="product-thumb">
                                {p.image ? (
                                  <img src={p.image} alt="" />
                                ) : (
                                  <Package size={19} />
                                )}
                              </span>
                              <span>
                                <strong>{p.name}</strong>
                                <small>/{p.slug}</small>
                              </span>
                            </button>
                          </td>
                          <td>
                            <span
                              className={
                                "badge " + (p.published ? "green" : "")
                              }
                            >
                              {p.published ? "Published" : "Draft"}
                            </span>
                          </td>
                          <td>
                            <span className={p.stock <= 5 ? "low-stock" : ""}>
                              {p.stock} in stock
                            </span>
                          </td>
                          <td>{money(p.price)}</td>
                          <td>{p.category || "—"}</td>
                          <td>
                            <div className="row-actions">
                              <button
                                className="icon-btn"
                                aria-label={`Edit ${p.name}`}
                                onClick={() =>
                                  navigate("/admin/products/" + p.id + "/edit")
                                }
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                className="icon-btn"
                                aria-label={`Delete ${p.name}`}
                                onClick={() => setDeleting(p)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty
                  title={
                    data.products.length
                      ? "No matching products."
                      : "A collection waiting to happen."
                  }
                  description={
                    data.products.length
                      ? "Try another search or filter."
                      : "Add your first product. You can save it as a draft until you’re ready to share it."
                  }
                  action={
                    !data.products.length && (
                      <button
                        className="btn"
                        onClick={() => navigate("/admin/products/new")}
                      >
                        <Plus size={16} /> Add your first product
                      </button>
                    )
                  }
                />
              )}
            </section>
          )}
          {active.id === "orders" && (
            <section className="panel">
              <div className="table-toolbar">
                <select
                  aria-label="Filter order status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All orders</option>
                  {[
                    "NEW",
                    "CONFIRMED",
                    "SHIPPED",
                    "DELIVERED",
                    "CANCELLED",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <SearchField
                  value={search}
                  set={setSearch}
                  placeholder="Search orders…"
                />
              </div>
              {orders.length ? (
                <OrderTable orders={orders} open={setSelected} />
              ) : (
                <Empty
                  title="No orders to show."
                  description="New orders will land here, ready for you to take care of."
                />
              )}
            </section>
          )}
          {active.id === "messages" && (
            <section className="panel">
              <div className="panel-header">
                <h2>Customer messages</h2>
                <span className="badge">{data.messages.length} messages</span>
              </div>
              {data.messages.length ? (
                data.messages.map((m) => (
                  <article key={m.id} className="message">
                    <div>
                      <strong>{m.name}</strong>
                      <time>
                        {new Date(m.created_at).toLocaleDateString("en-IN")}
                      </time>
                    </div>
                    <a href={"mailto:" + m.email}>{m.email}</a>
                    <p>{m.message}</p>
                  </article>
                ))
              ) : (
                <Empty
                  title="A quiet inbox."
                  description="Messages from your storefront’s contact form will appear here."
                />
              )}
            </section>
          )}
          {active.id === "settings" && (
            <StoreSettings data={data} saved={saved} />
          )}
          <footer className="admin-footer">
            <span>SHIFTSTORE / STORE WORKSPACE</span>
            <span>A little more considered. Every day.</span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {selected && (
        <OrderEditor
          order={selected}
          onClose={() => setSelected(null)}
          onSave={async () => {
            setSelected(null);
            await saved("Order updated.");
          }}
        />
      )}
      {deleting && (
        <Modal title="Delete this product?" onClose={() => setDeleting(null)}>
          <div className="modal-body">
            <p>
              <strong>{deleting.name}</strong> will be removed from your
              catalog. Existing orders keep their product details.
            </p>
            <p className="muted">
              To temporarily hide it, save it as a draft instead.
            </p>
            <div className="modal-actions">
              <button
                className="btn secondary"
                onClick={() => setDeleting(null)}
              >
                Keep product
              </button>
              <button
                className="btn danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api(
                      "/admin/products/" + deleting.id,
                      write("DELETE"),
                    );
                    setDeleting(null);
                    await saved("Product deleted.");
                    if (productRoute) navigate("/admin/products");
                  } catch (e: any) {
                    setError(e.message);
                    setDeleting(null);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Deleting…" : "Delete product"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Stat({ label, value, caption, icon }: any) {
  return (
    <div className="stat-card">
      <div>
        <span>{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{caption}</small>
    </div>
  );
}
function SearchField({ value, set, placeholder }: any) {
  return (
    <div className="search-input">
      <Search size={16} />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}
function Login({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(
        "/admin/login",
        write("POST", Object.fromEntries(new FormData(e.currentTarget))),
      );
      onLogin();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <div className="login-story">
        <Brand />
        <div>
          <span className="eyebrow">BEHIND THE GOOD THINGS</span>
          <h1>
            A considered store.
            <br />
            <em>A clear perspective.</em>
          </h1>
          <p>
            Your collection, your customers, your next chapter.
            <br />
            All in one thoughtful workspace.
          </p>
        </div>
        <span className="eyebrow">SHIFTSTORE / ADMINISTRATOR ACCESS</span>
      </div>
      <div className="login-side">
        <Link to="/" className="text-button login-back">
          Back to storefront <ArrowUpRight size={15} />
        </Link>
        <form className="form login-form" onSubmit={submit}>
          <span className="eyebrow">WELCOME BACK</span>
          <h2>Your workspace awaits.</h2>
          <p className="muted">Sign in to look after the little details.</p>
          <ErrorBox error={error} />
          <label>
            Email address
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              placeholder="you@yourstore.com"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <button className="btn full" disabled={busy}>
            {busy ? "Signing in…" : "Enter workspace"}
            <ArrowRight size={17} />
          </button>
          <p className="form-hint">A private space for your store’s team.</p>
        </form>
        <span className="login-footer">
          GOOD THINGS START BEHIND THE SCENES.
        </span>
      </div>
    </div>
  );
}
function ProductEditor({
  product,
  products,
  onClose,
  onSave,
  settings,
}: {
  product: Product | null;
  products: Product[];
  settings: Settings;
  onClose: () => void;
  onSave: (id: string) => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [name, setName] = useState(product?.name || ""),
    [descriptionHtml, setDescriptionHtml] = useState<string | undefined>(
      product?.description_html || undefined,
    ),
    [slug, setSlug] = useState(product?.slug || ""),
    [images, setImages] = useState<string[]>(
      product?.images?.length
        ? product.images
        : product?.image
          ? [product.image]
          : [],
    ),
    [imageUrl, setImageUrl] = useState(""),
    [category, setCategory] = useState(product?.category || ""),
    [price, setPrice] = useState(product ? String(product.price / 100) : ""),
    [comparePrice, setComparePrice] = useState(
      product?.compare_price ? String(product.compare_price / 100) : "",
    ),
    [stock, setStock] = useState(String(product?.stock ?? 0)),
    [sample, setSample] = useState(!!product?.is_sample),
    [relatedIds, setRelatedIds] = useState<string[]>(
      (product?.related_product_ids || []).filter((id) =>
        products.some((candidate) => candidate.id === id),
      ),
    ),
    [relatedSearch, setRelatedSearch] = useState(""),
    [dirty, setDirty] = useState(false),
    [uploading, setUploading] = useState(false);
  const savedRef = useRef(false);
  useEffect(() => {
    const editorPath = window.location.pathname;
    const guard = (event: PopStateEvent) => {
      if (window.location.pathname === editorPath || !dirty || savedRef.current)
        return;
      if (!window.confirm("Discard unsaved product changes?")) {
        window.history.pushState({}, "", editorPath);
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener("popstate", guard, true);
    return () => window.removeEventListener("popstate", guard, true);
  }, [dirty]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);
  const leave = () => {
    if (!dirty || window.confirm("Discard unsaved product changes?")) {
      savedRef.current = true;
      onClose();
    }
  };
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    setDirty(true);
    const files = Array.from(input.files || []);
    if (!files.length) return;
    setError("");
    if (images.length + files.length > 10) {
      setError("Choose up to 10 images.");
      return;
    }
    if (
      files.some(
        (file) =>
          !["image/png", "image/jpeg", "image/webp"].includes(file.type),
      )
    ) {
      setError("Upload PNG, JPEG or WebP images only.");
      return;
    }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Each image must be smaller than 5 MB.");
      return;
    }
    setUploading(true);
    try {
      for (const file of files) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const result = await api(
          "/admin/uploads",
          write("POST", { data: base64 }),
        );
        setImages((current) => [...current, result.url]);
      }
    } catch (error: any) {
      setError(
        error.message ||
          "Image upload failed. Successfully uploaded photos are retained.",
      );
    } finally {
      setUploading(false);
      input.value = "";
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const body = {
      ...Object.fromEntries(form),
      name,
      slug,
      description: product?.description || "",
      ...(descriptionHtml !== undefined
        ? { description_html: descriptionHtml }
        : {}),
      images,
      image: images[0] || "",
      price: Math.round(Number(form.get("price")) * 100),
      compare_price: Math.round(Number(form.get("compare_price")) * 100),
      stock: Number(form.get("stock")),
      published: form.get("published") === "on",
      featured: form.get("featured") === "on",
      is_sample: form.get("is_sample") === "on",
      related_product_ids: relatedIds,
    };
    try {
      const result = await api<{ id?: string }>(
        "/admin/products" + (product ? "/" + product.id : ""),
        write(product ? "PATCH" : "POST", body),
      );
      savedRef.current = true;
      setDirty(false);
      onSave(product?.id || result.id!);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      onChange={() => setDirty(true)}
      className="m-pdp product-presentation admin-inline-editor form"
      style={productPalette(category)}
    >
      <div className="admin-inline-top">
        <span className="eyebrow">
          {product ? "EDIT PRODUCT" : "ADD PRODUCT"}
        </span>
        <ErrorBox error={error} />
      </div>
      <ProductGallery name={name} images={images}>
        <div className="admin-gallery-controls">
          <h3>Product photos ({images.length}/10)</h3>
          <p className="muted">
            The first photo is the cover shown in product listings.
          </p>
          <div className="admin-photo-grid">
            {images.map((url, index) => (
              <div key={url + index} className="admin-photo">
                <img src={url} alt={`Product photo ${index + 1}`} />
                <span>
                  {index === 0 ? "Cover photo" : `Photo ${index + 1}`}
                </span>
                <div>
                  <button
                    type="button"
                    disabled={uploading || index === 0}
                    onClick={() => {
                      setDirty(true);
                      setImages((current) => {
                        const next = [...current];
                        [next[index - 1], next[index]] = [
                          next[index],
                          next[index - 1],
                        ];
                        return next;
                      });
                    }}
                    aria-label={`Move photo ${index + 1} earlier`}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    disabled={uploading || index === images.length - 1}
                    onClick={() => {
                      setDirty(true);
                      setImages((current) => {
                        const next = [...current];
                        [next[index], next[index + 1]] = [
                          next[index + 1],
                          next[index],
                        ];
                        return next;
                      });
                    }}
                    aria-label={`Move photo ${index + 1} later`}
                  >
                    →
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setDirty(true);
                      setImages((current) =>
                        current.filter((_, i) => i !== index),
                      );
                    }}
                    aria-label={`Remove photo ${index + 1}`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
          <label>
            Upload product photos
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              onChange={upload}
              disabled={uploading || images.length >= 10}
            />
            <small className="muted">
              {uploading
                ? "Uploading…"
                : "PNG, JPEG or WebP. Up to 5 MB each; 10 photos total."}
            </small>
          </label>
          <label>
            Or add an image URL
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://…"
            />
          </label>
          <button
            type="button"
            disabled={uploading || images.length >= 10 || !imageUrl.trim()}
            onClick={() => {
              const url = imageUrl.trim();
              if (!/^https:\/\//.test(url)) {
                setError("Use a public HTTPS image URL.");
                return;
              }
              setImages((current) => [...new Set([...current, url])]);
              setDirty(true);
              setImageUrl("");
            }}
          >
            Add photo URL
          </button>
        </div>
      </ProductGallery>
      <div className="m-pdp-info admin-inline-info">
        <label>
          Product name
          <input
            className="inline-title-input"
            required
            maxLength={140}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!product)
                setSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-|-$/g, ""),
                );
            }}
            placeholder="e.g. The everyday ceramic vase"
          />
        </label>
        <label>
          URL slug
          <input
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
          />
          <small className="muted">/products/{slug || "your-product"}</small>
        </label>
        <label>
          Category
          <input
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            maxLength={80}
            placeholder="e.g. Home objects"
          />
        </label>

        <div className="admin-inline-price">
          <h2>Price and availability</h2>
          <div className="form-grid">
            <label>
              Price (₹)
              <input
                name="price"
                type="number"
                required
                min="0.01"
                max="1000000"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
            <label>
              Compare-at price (₹)
              <input
                name="compare_price"
                type="number"
                min="0"
                step="0.01"
                value={comparePrice}
                onChange={(e) => setComparePrice(e.target.value)}
                placeholder="Optional"
              />
            </label>
          </div>
          <label>
            Available stock
            <input
              name="stock"
              type="number"
              required
              min="0"
              max="1000000"
              step="1"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
            />
          </label>
        </div>
        <p className="m-stock">
          {sample
            ? "Sample preview — not for sale"
            : Number(stock) > 0
              ? "In stock"
              : "Currently out of stock"}
        </p>
        <div className="m-pdp-actions">
          <button type="button" className="m-outline" disabled>
            Add to cart
          </button>
          <button type="button" className="m-primary" disabled>
            Buy now
          </button>
        </div>
        <small>Purchase actions are disabled while editing.</small>
        <div className="m-delivery-box">
          <strong>Delivery details</strong>
          <p>Customers can set a delivery PIN on the storefront.</p>
        </div>
      </div>
      <div className="product-presentation-sections admin-inline-sections">
        <section>
          <h2>Product description</h2>

          <div>
            <label>Description</label>
            <DescriptionSectionsEditor
              initialHtml={product?.description_html}
              plain={product?.description}
              onChange={(html) => {
                setDescriptionHtml(html);
                setDirty(true);
              }}
            />
          </div>
          <fieldset className="form">
            <legend>Search appearance</legend>
            <label>
              SEO title
              <input
                name="seo_title"
                maxLength={70}
                defaultValue={product?.seo_title}
                placeholder="Product name | Shift.Store"
              />
            </label>
            <label>
              SEO description
              <textarea
                name="seo_description"
                maxLength={180}
                rows={3}
                defaultValue={product?.seo_description}
                placeholder="Describe the item and its useful features in 1–2 sentences."
              />
            </label>
            <small>
              Leave blank to use the product name and description. Keep claims
              accurate; no keyword stuffing.
            </small>
            <label className="checkbox">
              <input
                name="is_sample"
                type="checkbox"
                checked={sample}
                onChange={(e) => setSample(e.target.checked)}
              />
              Sample only — disable purchasing and search indexing
            </label>
          </fieldset>
        </section>
        <aside className="admin-inline-options">
          <h2>Publication</h2>
          <div className="editor-flags">
            <label className="checkbox">
              <input
                name="published"
                type="checkbox"
                defaultChecked={product?.published}
              />
              <span>
                <strong>Publish to storefront</strong>
                <small>Leave unchecked to keep this as a draft.</small>
              </span>
            </label>
            <label className="checkbox">
              <input
                name="featured"
                type="checkbox"
                defaultChecked={product?.featured}
              />
              <span>
                <strong>Feature this product</strong>
                <small>Show it first in the collection.</small>
              </span>
            </label>
          </div>
        </aside>
      </div>
      <section className="admin-related-editor" aria-labelledby="admin-related-title">
        <div className="pdp-section-heading">
          <div>
            <span className="pdp-eyebrow">COMPLETE THE COLLECTION</span>
            <h2 id="admin-related-title">Related products</h2>
          </div>
          <span className="admin-related-count">{relatedIds.length}/4 selected</span>
        </div>
        <p>
          Choose up to four products in the order you want customers to see them.
          If you leave this empty, the store suggests products automatically.
          Drafts appear only after you publish them.
        </p>
        <label className="admin-related-search">
          Search your products
          <input
            type="search"
            value={relatedSearch}
            onChange={(event) => setRelatedSearch(event.target.value)}
            placeholder="Search by name or category"
          />
        </label>
        <div className="admin-related-grid">
          {products
            .filter((candidate) => candidate.id !== product?.id)
            .filter((candidate) =>
              `${candidate.name} ${candidate.category}`
                .toLowerCase()
                .includes(relatedSearch.trim().toLowerCase()),
            )
            .map((candidate) => {
              const position = relatedIds.indexOf(candidate.id);
              const selected = position >= 0;
              return (
                <button
                  type="button"
                  key={candidate.id}
                  className="admin-related-option"
                  aria-pressed={selected}
                  disabled={!selected && relatedIds.length >= 4}
                  onClick={() => {
                    setDirty(true);
                    setRelatedIds((current) =>
                      current.includes(candidate.id)
                        ? current.filter((id) => id !== candidate.id)
                        : [...current, candidate.id],
                    );
                  }}
                >
                  {candidate.image ? (
                    <img src={candidate.image} alt="" />
                  ) : (
                    <span className="admin-related-placeholder"><Package size={24} /></span>
                  )}
                  <span className="admin-related-option-copy">
                    <strong>{candidate.name}</strong>
                    <small>{candidate.category || "Uncategorized"} · {money(candidate.price)}{!candidate.published ? " · Draft" : ""}</small>
                  </span>
                  <span className="admin-related-select">{selected ? position + 1 : "+"}</span>
                </button>
              );
            })}
        </div>
        {products.filter((candidate) => candidate.id !== product?.id).length === 0 && (
          <p className="admin-related-empty">Add another product to start choosing related items.</p>
        )}
      </section>
      <div className="admin-inline-actions">
        {" "}
        <div className="modal-actions">
          <button type="button" className="btn secondary" onClick={leave}>
            Cancel
          </button>
          <button className="btn" disabled={busy || uploading}>
            {busy ? "Saving…" : uploading ? "Uploading…" : "Save product"}{" "}
            <Check size={16} />
          </button>
        </div>
      </div>
    </form>
  );
}
function OrderTable({
  orders,
  open,
}: {
  orders: Order[];
  open: (o: Order) => void;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Status</th>
            <th>Payment</th>
            <th>Total</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>
                <strong>{o.number}</strong>
                <small>
                  {new Date(o.created_at).toLocaleDateString("en-IN")}
                </small>
              </td>
              <td>{o.customer}</td>
              <td>
                <span
                  className={
                    "badge " +
                    (o.status === "CANCELLED"
                      ? "red"
                      : o.status === "DELIVERED"
                        ? "green"
                        : "amber")
                  }
                >
                  {o.status.toLowerCase()}
                </span>
              </td>
              <td>
                <span>{o.payment_method}</span>
                <small>{o.payment_status.toLowerCase()}</small>
                {!!o.cancellation_requested_at && (
                  <span className="badge amber">Cancellation requested</span>
                )}
                {o.refund_status === "PENDING" && (
                  <span className="badge amber">Refund processing</span>
                )}
                {o.refund_status === "FAILED" && (
                  <span className="badge amber">Refund needs attention</span>
                )}
              </td>
              <td>{money(o.total)}</td>
              <td>
                <button
                  className="icon-btn"
                  aria-label={`View ${o.number}`}
                  onClick={() => open(o)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function OrderEditor({
  order: o,
  onClose,
  onSave,
}: {
  order: Order;
  onClose: () => void;
  onSave: () => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const transitions: Record<string, string[]> = {
    NEW: ["CONFIRMED"],
    CONFIRMED: ["SHIPPED"],
    SHIPPED: ["DELIVERED"],
    DELIVERED: [],
    CANCELLED: [],
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(
        "/admin/orders/" + o.id,
        write("PATCH", Object.fromEntries(new FormData(e.currentTarget))),
      );
      onSave();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={o.number} onClose={() => !busy && onClose()}>
      <form onSubmit={submit} className="modal-body form">
        <ErrorBox error={error} />
        {(["NEW", "CONFIRMED"].includes(o.status) ||
          ["PENDING", "FAILED"].includes(o.refund_status || "")) && (
          <CancellationReview order={o} saved={onSave} />
        )}
        <div className="order-customer">
          <div>
            <div className="eyebrow">DELIVER TO</div>
            <h3>{o.customer}</h3>
            <p>
              {o.address}
              <br />
              {o.city}, {o.state} — {o.pincode}
            </p>
            <p>
              {o.phone}
              <br />
              {o.email}
            </p>
          </div>
          <span className="badge">{o.payment_status}</span>
        </div>
        {o.items.map((i, index) => (
          <div key={index} className="order-item">
            <span>
              {i.name}
              <small>
                {i.quantity} × {money(i.price)}
              </small>
            </span>
            <strong>{money(i.quantity * i.price)}</strong>
          </div>
        ))}
        <div className="order-receipt">
          <span>Total · {o.payment_method}</span>
          <strong>{money(o.total)}</strong>
        </div>
        <label>
          Fulfillment status
          <select name="status" defaultValue={o.status}>
            {[o.status, ...(transitions[o.status] || [])].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tracking reference
          <input
            name="tracking"
            maxLength={200}
            defaultValue={o.tracking}
            placeholder="Carrier and tracking number"
          />
        </label>
        <p className="form-hint">
          Cancelling an unpaid order restores inventory. Delivered COD orders
          are marked paid.
        </p>
        <button className="btn full" disabled={busy}>
          {busy ? "Saving…" : "Update order"} <Check size={16} />
        </button>
      </form>
    </Modal>
  );
}
function StoreSettings({
  data,
  saved,
}: {
  data: AdminData;
  saved: (message: string) => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [passwordError, setPasswordError] = useState(""),
    [changing, setChanging] = useState(false);
  const s = data.settings;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    try {
      await api(
        "/admin/settings",
        write("PATCH", {
          ...Object.fromEntries(form),
          codEnabled: form.get("codEnabled") === "on",
          orderEmailsEnabled: form.get("orderEmailsEnabled") === "on",
          seoIndexingEnabled: form.get("seoIndexingEnabled") === "on",
          shippingFee: Math.round(Number(form.get("shippingFee")) * 100),
          freeShippingThreshold: Math.round(
            Number(form.get("freeShippingThreshold")) * 100,
          ),
          deliveryMinDays: Number(form.get("deliveryMinDays")),
          deliveryMaxDays: Number(form.get("deliveryMaxDays")),
        }),
      );
      await saved("Store settings saved.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function password(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setPasswordError("");
    setChanging(true);
    try {
      await api(
        "/admin/password",
        write("POST", Object.fromEntries(new FormData(form))),
      );
      form.reset();
      await saved("Password changed. Other sessions have been signed out.");
    } catch (e: any) {
      setPasswordError(e.message);
    } finally {
      setChanging(false);
    }
  }
  return (
    <div className="settings-wrap">
      <form className="form" onSubmit={submit}>
        <ErrorBox error={error} />
        <section className="panel settings-panel">
          <h2>Your store identity</h2>
          <p>The small details that introduce you to the world.</p>
          <div className="form-grid">
            <label>
              Store name
              <input
                name="name"
                required
                maxLength={80}
                defaultValue={s.name}
              />
            </label>
            <label>
              Tagline
              <input name="tagline" maxLength={160} defaultValue={s.tagline} />
            </label>
          </div>
          <label>
            Introduction
            <textarea
              name="description"
              rows={3}
              maxLength={1000}
              defaultValue={s.description}
            />
          </label>
          <div className="form-grid">
            <label>
              Support email
              <input name="email" type="email" defaultValue={s.email} />
            </label>
            <label>
              Support phone
              <input name="phone" type="tel" defaultValue={s.phone} />
            </label>
          </div>
        </section>
        <section className="panel settings-panel">
          <h2>Delivery & returns</h2>
          <p>Keep expectations clear from the first click.</p>
          <div className="form-grid">
            <label>
              Shipping charge (₹)
              <input
                name="shippingFee"
                type="number"
                required
                min="0"
                step="0.01"
                defaultValue={s.shippingFee / 100}
              />
            </label>
            <label>
              Free shipping above (₹)
              <input
                name="freeShippingThreshold"
                type="number"
                required
                min="0"
                step="0.01"
                defaultValue={s.freeShippingThreshold / 100}
              />
              <small className="muted">
                Set to 0 to disable the threshold.
              </small>
            </label>
          </div>
          <div className="form-grid">
            <label>
              Earliest estimated delivery (calendar days)
              <input
                name="deliveryMinDays"
                type="number"
                required
                min="1"
                max="60"
                step="1"
                defaultValue={s.deliveryMinDays ?? 3}
              />
            </label>
            <label>
              Latest estimated delivery (calendar days)
              <input
                name="deliveryMaxDays"
                type="number"
                required
                min="1"
                max="60"
                step="1"
                defaultValue={s.deliveryMaxDays ?? 7}
              />
            </label>
          </div>
          <p className="muted">
            Shown after a customer verifies a PIN. This is an estimate, not a
            courier serviceability guarantee.
          </p>
          <label>
            Shipping policy
            <textarea
              name="shippingPolicy"
              rows={3}
              maxLength={5000}
              defaultValue={informationPage("/shipping-policy", s)?.text}
            />
          </label>
          <label>
            Return policy
            <textarea
              name="returnPolicy"
              rows={3}
              maxLength={5000}
              defaultValue={informationPage("/return-policy", s)?.text}
            />
          </label>
        </section>
        <section className="panel settings-panel">
          <div className="settings-heading">
            <CreditCard size={22} />
            <h2>Payment methods</h2>
          </div>
          <p>
            Offer COD now. Connect an online payment provider when you’re ready.
          </p>
          <label className="checkbox payment-option">
            <input
              name="codEnabled"
              type="checkbox"
              defaultChecked={s.codEnabled}
            />
            <span>
              <strong>Cash on delivery</strong>
              <small>Customers pay when their order is delivered.</small>
            </span>
            <span className="badge green">Available</span>
          </label>
          <label>
            Online payment provider
            <select name="paymentProvider" defaultValue={s.paymentProvider}>
              <option value="">Not connected</option>
              {data.providers.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="notice">
            {data.providers.length
              ? "Choose an installed provider to enable online payments."
              : "No online gateway connected yet. Customers will only see the payment methods you enable."}
          </div>
        </section>
        <section className="panel settings-panel">
          <h2>Business identity & customer information</h2>
          <p>
            Publish verified facts so customers can identify and contact your
            business.
          </p>
          <label>
            Public business address
            <textarea
              name="businessAddress"
              defaultValue={s.businessAddress}
              rows={3}
              maxLength={500}
            />
          </label>
          <label>
            About your business
            <textarea
              name="aboutText"
              defaultValue={s.aboutText}
              rows={5}
              maxLength={5000}
            />
          </label>
          <label>
            Delivery estimate
            <input
              name="deliveryEstimate"
              defaultValue={s.deliveryEstimate}
              maxLength={200}
              placeholder="Enter your actual dispatch/delivery timeframe"
            />
          </label>
          <label>
            Grievance contact details
            <textarea
              name="grievanceContact"
              defaultValue={s.grievanceContact}
              rows={3}
              maxLength={1000}
              placeholder="Designated contact name, email and contact details"
            />
          </label>
        </section>
        <section className="panel settings-panel">
          <h2>Policy pages & frequently asked questions</h2>
          <p>
            Review these drafts against your actual operations before launch.
            Add return eligibility/window, shipping coverage/timeframes, return
            costs, refund timing and privacy retention details. Do not publish
            promises your business cannot meet. Use ## Heading and blank lines
            to create sections.
          </p>
          {Object.entries(informationPages)
            .filter(
              ([, info]) =>
                !["returnPolicy", "shippingPolicy"].includes(info.field),
            )
            .map(([path, info]) => (
              <label key={path}>
                {info.title}
                <textarea
                  name={info.field}
                  defaultValue={s[info.field] || info.fallback}
                  rows={10}
                  maxLength={10000}
                />
                <a href={path} target="_blank" rel="noreferrer">
                  Preview page ↗
                </a>
              </label>
            ))}
          <p>
            Shipping and return policy text is edited in the shipping section
            above. All policy pages are linked in the storefront footer and
            customer-care hub.
          </p>
        </section>
        <section className="panel settings-panel">
          <h2>Search engines & sharing</h2>
          <label>
            Public website URL
            <input
              type="url"
              name="siteUrl"
              defaultValue={s.siteUrl}
              placeholder="https://your-domain.com"
            />
          </label>
          <label>
            Homepage SEO title
            <input
              name="seoTitle"
              maxLength={70}
              defaultValue={s.seoTitle}
              placeholder={s.name + " | Home décor & seasonal finds"}
            />
          </label>
          <label>
            Homepage SEO description
            <textarea
              name="seoDescription"
              maxLength={180}
              rows={3}
              defaultValue={s.seoDescription}
            />
          </label>
          <label className="checkbox">
            <input
              name="seoIndexingEnabled"
              type="checkbox"
              defaultChecked={s.seoIndexingEnabled}
            />
            Allow public pages in search engines
          </label>
          <p>
            Enable only on your live HTTPS domain when real product photos,
            contact information and policies are ready. Demo, sample products
            and private pages always stay excluded.
          </p>
          <p>
            Sitemap: /sitemap.xml · Crawler rules: /robots.txt. Product pages
            include canonical URLs, share metadata and product structured data
            automatically.
          </p>
        </section>
        <section className="panel settings-panel">
          <h2>Order email notifications</h2>
          <p className="muted">
            Customers automatically receive their order reference, items,
            delivery details and a tracking link after COD placement or verified
            online payment. Customer confirmations are independent of the admin
            alert checkbox below and require server SMTP configuration. Delivery
            counts include both types.
          </p>
          <p>
            Receive an email for confirmed COD orders and verified online
            payments.
          </p>
          <label className="checkbox">
            <input
              type="checkbox"
              name="orderEmailsEnabled"
              defaultChecked={s.orderEmailsEnabled}
            />
            Email new orders to the admin
          </label>
          <label>
            Order recipient email
            <input
              type="email"
              name="orderEmail"
              maxLength={200}
              defaultValue={s.orderEmail || ""}
              placeholder="orders@yourstore.com"
            />
          </label>
          <p className="notice">
            {data.mail.configured
              ? "SMTP is configured on the server."
              : "SMTP is not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM to .env.local, then restart the server. Credentials are never shown here."}
          </p>
          <p>
            {data.mail.sent} sent · {data.mail.pending} pending ·{" "}
            {data.mail.failed} awaiting retry
          </p>
          <button
            type="button"
            className="btn secondary"
            disabled={!data.mail.configured || !data.mail.pending}
            onClick={async () => {
              try {
                await api("/admin/mail/retry", write("POST", {}));
                await saved("Pending emails queued for retry.");
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            Retry pending emails
          </button>
          <small>
            Failed deliveries retry automatically. Checkout succeeds even if
            email delivery is delayed.
          </small>
        </section>
        <div className="settings-save">
          <button className="btn" disabled={busy}>
            {busy ? "Saving…" : "Save store settings"} <Check size={16} />
          </button>
        </div>
      </form>
      <form onSubmit={password} className="panel settings-panel form">
        <h2>Account security</h2>
        <p>Choose a unique password with at least 12 characters.</p>
        <ErrorBox error={passwordError} />
        <div className="form-grid">
          <label>
            Current password
            <input
              name="current"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <label>
            New password
            <input
              name="password"
              type="password"
              required
              minLength={12}
              maxLength={256}
              autoComplete="new-password"
            />
          </label>
        </div>
        <button className="btn secondary" disabled={changing}>
          {changing ? "Updating…" : "Change password"}
        </button>
      </form>
    </div>
  );
}

function CancellationReview({
  order,
  saved,
}: {
  order: Order;
  saved: () => void;
}) {
  const [note, setNote] = useState(""),
    [handled, setHandled] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function resolve(action: string) {
    if (
      action === "cancel" &&
      !window.confirm(
        `Cancel ${order.number}? Any captured online payment will receive a full refund of ${money(order.total)}.`,
      )
    )
      return;
    setBusy(true);
    try {
      await api(
        "/admin/orders/" + order.id + "/cancellation",
        write("POST", { action, note, gatewayHandled: handled }),
      );
      saved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="notice form">
      <h3>
        {order.cancellation_requested_at
          ? "Cancellation request"
          : "Cancel this order"}
      </h3>
      <p>
        {order.cancellation_reason ||
          "Cancel before shipping. Paid online orders initiate a full refund through the payment provider."}
      </p>
      <button
        type="button"
        disabled={busy || note.length < 3}
        onClick={() => resolve("cancel")}
      >
        {busy
          ? "Processing…"
          : order.refund_status === "PENDING"
            ? "Check refund status"
            : order.payment_method !== "COD"
              ? "Cancel through gateway / refund"
              : "Cancel order"}
      </button>
      <ErrorBox error={error} />
      <label>
        Cancellation reason / manual provider reference
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
        />
      </label>
      {order.payment_method !== "COD" && (
        <label className="checkbox">
          <input
            type="checkbox"
            checked={handled}
            onChange={(e) => setHandled(e.target.checked)}
          />
          I have completed the refund or terminated the unpaid payment session
          in the gateway dashboard. This action only records that result.
        </label>
      )}
      <button
        type="button"
        disabled={
          busy ||
          note.length < 3 ||
          (order.payment_method !== "COD" && !handled)
        }
        onClick={() => resolve("complete")}
      >
        Record cancellation completed
      </button>
      <button
        type="button"
        disabled={busy || note.length < 3}
        onClick={() => resolve("reject")}
      >
        Decline request with note
      </button>
    </div>
  );
}
