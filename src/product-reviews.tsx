import { useEffect, useState, type FormEvent } from "react";
import { Star, MessageSquareText, Pencil, Trash2 } from "lucide-react";
import { api, write } from "./lib";
import { CustomerAuth, useCustomer } from "./customer";
import { Modal } from "./ui";

interface Review {
  id: string;
  rating: number;
  title: string;
  body: string;
  author: string;
  created_at: string;
  mine: boolean;
}
const demoReviews: Review[] = [
  {
    id: "demo-review-one",
    rating: 5,
    title: "Example review layout",
    body: "This is demonstration text showing how a customer review would appear after someone submits feedback.",
    author: "Demo content",
    created_at: "",
    mine: false,
  },
  {
    id: "demo-review-two",
    rating: 4,
    title: "Example product feedback",
    body: "Ratings and comments on live products come from signed-in customers. This example is not a real testimonial.",
    author: "Demo content",
    created_at: "",
    mine: false,
  },
];
export interface ReviewSummary {
  count: number;
  average: number;
}

function Stars({ rating, label }: { rating: number; label?: string }) {
  return (
    <span
      className="pdp-stars"
      aria-label={label || `${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={15}
          fill={star <= Math.round(rating) ? "currentColor" : "none"}
        />
      ))}
    </span>
  );
}

export function ProductReviews({
  productId,
  mode,
  sample,
  onSummary,
}: {
  productId: string;
  mode: "store" | "details" | "demo";
  sample?: boolean;
  onSummary?: (summary: ReviewSummary) => void;
}) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<ReviewSummary>({
    count: 0,
    average: 0,
  });
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const { user } = useCustomer();
  const load = async () => {
    if (mode === "demo") return;
    try {
      const result = await api<{ reviews: Review[]; summary: ReviewSummary }>(
        mode === "details"
          ? `/admin/products/${productId}/reviews`
          : `/products/${productId}/reviews`,
      );
      setReviews(result.reviews);
      setSummary(result.summary);
      onSummary?.(result.summary);
      setError("");
      setUnavailable(false);
    } catch (cause: any) {
      setUnavailable(true);
      setError("Reviews are unavailable right now. Please try again shortly.");
    }
  };
  useEffect(() => {
    if (mode === "demo") {
      setReviews(demoReviews);
      setSummary({ count: 2, average: 4.5 });
      onSummary?.({ count: 2, average: 4.5 });
      return;
    }
    void load();
  }, [productId, mode]);
  const mine = reviews.find((review) => review.mine);
  const startWriting = () => {
    if (!user) {
      setSignIn(true);
      return;
    }
    setRating(mine?.rating || 5);
    setTitle(mine?.title || "");
    setBody(mine?.body || "");
    setWriting(true);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(
        `/products/${productId}/reviews`,
        write("POST", { rating, title, body }),
      );
      setWriting(false);
      await load();
    } catch (cause: any) {
      setError(cause.message || "Your review could not be saved.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="pdp-reviews"
      id="reviews"
      aria-labelledby="reviews-title"
    >
      <div className="pdp-section-heading">
        <div>
          <span className="pdp-eyebrow">FROM OUR CUSTOMERS</span>
          <h2 id="reviews-title">Ratings &amp; reviews</h2>
          {mode === "demo" && <span className="pdp-demo-disclosure">DEMO CONTENT · NOT CUSTOMER REVIEWS</span>}
        </div>
        {mode === "store" && !sample && !unavailable && (
          <button
            className="pdp-review-button"
            type="button"
            onClick={startWriting}
          >
            {mine ? <Pencil size={17} /> : <MessageSquareText size={17} />}
            {mine ? "Edit your review" : "Write a review"}
          </button>
        )}
      </div>
      {unavailable ? (
        <div className="pdp-review-empty" role="status">
          <MessageSquareText size={28} />
          <div>
            <strong>Reviews are temporarily unavailable</strong>
            <p>Please try again shortly.</p>
          </div>
        </div>
      ) : summary.count > 0 ? (
        <div className="pdp-review-summary">
          <strong>{summary.average.toFixed(1)}</strong>
          <div>
            <Stars rating={summary.average} />
            <span>
              {mode === "demo"
                ? "Example rating · demo only"
                : `Based on ${summary.count} ${summary.count === 1 ? "review" : "reviews"}`}
            </span>
          </div>
        </div>
      ) : (
        <div className="pdp-review-empty">
          <MessageSquareText size={28} />
          <div>
            <strong>No reviews yet</strong>
            <p>
              {sample || mode === "demo"
                ? "Reviews are unavailable for this sample listing."
                : "Be the first to share your experience with this product."}
            </p>
          </div>
        </div>
      )}
      {!unavailable && !!reviews.length && (
        <div className="pdp-review-list">
          {reviews.map((review) => (
            <article className="pdp-review-card" key={review.id}>
              <div className="pdp-review-card-top">
                <Stars rating={review.rating} />
                {mode !== "demo" && <span>
                  {new Date(review.created_at).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>}
              </div>
              <h3>{review.title}</h3>
              <p>{review.body}</p>
              <div className="pdp-review-card-foot">
                <span>{mode === "demo" ? "Example only · Not a customer review" : `By ${review.author}`}</span>
                {mode === "details" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      if (!window.confirm("Remove this review?")) return;
                      setBusy(true);
                      try {
                        await api(
                          `/admin/reviews/${review.id}`,
                          write("DELETE"),
                        );
                        await load();
                      } catch (cause: any) {
                        setError(cause.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {error && !writing && !unavailable && (
        <p className="pdp-review-error" role="alert">
          {error}
        </p>
      )}
      {signIn && (
        <Modal title="Sign in to review" onClose={() => setSignIn(false)}>
          <div className="modal-body">
            <CustomerAuth
              onSuccess={() => {
                setSignIn(false);
                setWriting(true);
              }}
            />
          </div>
        </Modal>
      )}
      {writing && (
        <Modal
          title={mine ? "Edit your review" : "Write a review"}
          onClose={() => !busy && setWriting(false)}
        >
          <form className="form modal-body pdp-review-form" onSubmit={submit}>
            <label>Your rating</label>
            <div
              className="pdp-rating-input"
              role="group"
              aria-label="Your rating"
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                >
                  <Star
                    size={27}
                    fill={value <= rating ? "currentColor" : "none"}
                  />
                </button>
              ))}
            </div>
            <label>
              Review title
              <input
                required
                minLength={3}
                maxLength={80}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Summarize your experience"
              />
            </label>
            <label>
              Your review
              <textarea
                required
                minLength={20}
                maxLength={1000}
                rows={5}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="What would another customer want to know?"
              />
            </label>
            {error && (
              <p className="pdp-review-error" role="alert">
                {error}
              </p>
            )}
            <button className="m-primary" disabled={busy}>
              {busy ? "Saving…" : "Post review"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
