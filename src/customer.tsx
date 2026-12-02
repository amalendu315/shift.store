import { useEffect, useState, type FormEvent } from "react";
import { api, write } from "./lib";
import { ErrorBox } from "./ui";
export interface Customer {
  id: string;
  name: string;
  email: string;
}
export function useCustomer() {
  const [user, setUser] = useState<Customer | null>(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const load = () =>
      api("/customer/me")
        .then((r) => {
          if (active) setUser(r.user);
        })
        .catch(() => {
          if (active) setUser(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    load();
    addEventListener("customer-change", load);
    addEventListener("storage", load);
    addEventListener("focus", load);
    return () => {
      active = false;
      removeEventListener("customer-change", load);
      removeEventListener("storage", load);
      removeEventListener("focus", load);
    };
  }, []);
  return { user, loading };
}
export function customerChanged() {
  localStorage.setItem("shift-auth-change", String(Date.now()));
  dispatchEvent(new Event("customer-change"));
}
export function CustomerAuth({
  onSuccess,
  initialRegister = false,
}: {
  onSuccess?: () => void;
  initialRegister?: boolean;
}) {
  const [register, setRegister] = useState(initialRegister),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (register && values.password !== values.confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(
        "/customer/" + (register ? "register" : "login"),
        write("POST", values),
      );
      customerChanged();
      onSuccess?.();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="form">
      <h2>
        {register ? "Create your customer account" : "Sign in to your account"}
      </h2>
      <p>
        Your orders and delivery details are private to your account. You can
        continue shopping after signing in.
      </p>
      <ErrorBox error={error} />
      {register && (
        <label>
          Full name
          <input
            name="name"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
          />
        </label>
      )}
      <label>
        Email address
        <input
          name="email"
          type="email"
          required
          maxLength={200}
          autoComplete="username"
        />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          minLength={register ? 12 : 1}
          maxLength={128}
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      {register && (
        <>
          <p className="form-hint">
            Use at least 12 characters. You'll use this password to check your
            orders later.
          </p>
          <label>
            Confirm password
            <input
              name="confirm"
              type="password"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
            />
          </label>
        </>
      )}
      <button className="m-primary" disabled={busy}>
        {busy
          ? "Please wait…"
          : register
            ? "Create account & continue"
            : "Sign in & continue"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setRegister(!register);
          setError("");
        }}
      >
        {register
          ? "Already have an account? Sign in"
          : "New here? Create an account"}
      </button>
    </form>
  );
}
export function CustomerAccount() {
  const { user, loading } = useCustomer();
  const [error, setError] = useState("");
  if (loading) return <p>Loading your account…</p>;
  return (
    <section className="m-info-page">
      {user ? (
        <>
          <h1>Hello, {user.name}</h1>
          <p>{user.email}</p>
          <p>Your orders and shipping details are available in My orders.</p>
          <ErrorBox error={error} />
          <button
            className="m-primary"
            onClick={async () => {
              try {
                await api("/customer/logout", write("POST", {}));
                localStorage.removeItem("shift-receipts");
                customerChanged();
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            Sign out
          </button>
        </>
      ) : (
        <CustomerAuth />
      )}
    </section>
  );
}
