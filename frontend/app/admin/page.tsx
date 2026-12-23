"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import SubmissionNotifications from "../components/SubmissionNotifications";
import { ACCESS_TOKEN_KEY, API_URL } from "../api-config";

type Submission = {
  id: number;
  destination: string;
  latitude: number | null;
  longitude: number | null;
  state: string;
  district: string;
  place_type: string;
  category: string;
  primary_activity: string;
  best_season: string;
  description: string;
  contributor_name: string;
  estimated_budget: number;
  approval_status: string;
  created_at: string;
};

export default function AdminDashboard() {
  const [places, setPlaces] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [access, setAccess] = useState<
    "checking" | "allowed" | "login" | "denied"
  >("checking");
  const [rejectId, setRejectId] = useState<number | null>(null);
  const [reason, setReason] = useState("");

  const loadPending = useCallback(async () => {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);

    if (!token) {
      setAccess("login");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/admin/community/pending`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      if (response.status === 401) {
        setAccess("login");
        return;
      }

      if (response.status === 403) {
        setAccess("denied");
        return;
      }

      if (!response.ok) {
        throw new Error("Failed to load pending submissions.");
      }

      const data = await response.json();
      setPlaces(Array.isArray(data.results) ? data.results : []);
      setAccess("allowed");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Connection error."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) void loadPending(); });
    return () => { active = false; };
  }, [loadPending]);

  async function reviewPlace(
    id: number,
    action: "approve" | "reject"
  ) {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);

    if (!token) {
      setAccess("login");
      return;
    }

    if (action === "reject" && reason.trim().length < 3) {
      setError("Please enter a rejection reason.");
      return;
    }

    setBusyId(id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/admin/community/${id}/${action}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            ...(action === "reject"
              ? { "Content-Type": "application/json" }
              : {}),
          },
          ...(action === "reject"
            ? { body: JSON.stringify({ reason: reason.trim() }) }
            : {}),
        }
      );

      if (response.status === 401) {
        setAccess("login");
        return;
      }

      if (response.status === 403) {
        setAccess("denied");
        return;
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          typeof data?.detail === "string"
            ? data.detail
            : "Review action failed."
        );
      }

      setMessage(
        action === "approve"
          ? "Destination approved successfully."
          : "Destination rejected successfully."
      );

      setRejectId(null);
      setReason("");
      await loadPending();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unexpected error."
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#071713] px-5 py-10 text-[#f6f2e9] md:px-12">
      <div className="mx-auto max-w-6xl">
        <header className="mb-12 flex flex-wrap items-center justify-between gap-5 border-b border-white/10 pb-6">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.35em] text-[#c5df9b]">
              HIDDEN GEM
            </p>
            <h1 className="text-3xl font-semibold md:text-5xl">
              Admin Dashboard
            </h1>
            <p className="mt-3 text-sm text-white/55">
              Community destination verification
            </p>
          </div>

          <Link
            href="/"
            className="rounded-full border border-white/20 px-6 py-3 text-sm transition hover:bg-white/10"
          >
            Back to Discover
          </Link>
        </header>

        {access === "login" && (
          <section className="rounded-2xl border border-white/10 bg-white/5 p-8">
            <h2 className="mb-3 text-2xl">Login required</h2>
            <p className="mb-6 text-white/60">
              Sign in with your administrator account to continue.
            </p>
            <Link
              href="/auth"
              className="inline-block rounded-full bg-[#d9f6a0] px-6 py-3 font-semibold text-[#071713]"
            >
              Go to Login
            </Link>
          </section>
        )}

        {access === "denied" && (
          <section className="rounded-2xl border border-red-400/20 bg-white/5 p-8">
            <h2 className="mb-3 text-2xl">Access denied</h2>
            <p className="text-white/60">
              This page is available only to authorized administrators.
            </p>
          </section>
        )}

        {error && (
          <p role="alert" className="mb-6 rounded-xl border border-red-400/30 p-4 text-red-300">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="mb-6 rounded-xl border border-[#d9f6a0]/30 p-4 text-[#d9f6a0]">
            {message}
          </p>
        )}

        {access === "allowed" && (
          <>
            <SubmissionNotifications />
            <Link href="/admin/activity" className="mb-6 inline-block rounded-full bg-[#d9f6a0] px-6 py-3 font-semibold text-[#173026]">User history & notifications ↗</Link>
            <section className="mb-10 grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-7">
                <p className="text-sm text-white/50">
                  Pending reviews
                </p>
                <p className="mt-3 text-5xl font-semibold text-[#d9f6a0]">
                  {places.length}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-7">
                <p className="text-sm text-white/50">
                  Review access
                </p>
                <p className="mt-4 text-2xl font-semibold">
                  Administrator
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-7">
                <p className="text-sm text-white/50">
                  Verification queue
                </p>
                <p className="mt-4 text-2xl font-semibold">
                  Active
                </p>
              </div>
            </section>

            <div className="mb-6 flex items-center justify-between gap-4">
              <h2 className="text-2xl font-semibold">
                Pending Destinations
              </h2>

              <button
                onClick={() => void loadPending()}
                disabled={loading || busyId !== null}
                className="rounded-full border border-white/20 px-5 py-2 text-sm disabled:opacity-50"
              >
                Refresh
              </button>
            </div>

            {loading ? (
              <p className="text-white/60">Loading submissions...</p>
            ) : places.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-10 text-center">
                <p className="text-2xl">All caught up!</p>
                <p className="mt-3 text-white/50">
                  No destinations are awaiting review.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {places.map((place) => (
                  <article
                    key={place.id}
                    className="rounded-2xl border border-white/10 bg-white/5 p-6 md:p-8"
                  >
                    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-2xl font-semibold">
                          {place.destination}
                        </h3>
                        <p className="mt-2 text-sm text-white/55">
                          {place.district}, {place.state}
                        </p>
                      </div>

                      <span className="rounded-full border border-yellow-300/30 px-4 py-2 text-xs text-yellow-200">
                        PENDING
                      </span>
                    </div>

                    <div className="mb-5 grid gap-3 text-sm text-white/70 md:grid-cols-2">
                      {place.latitude != null && place.longitude != null ? (
                        <a className="underline" target="_blank" rel="noreferrer"
                          href={`https://www.google.com/maps/search/?api=1&query=${place.latitude}%2C${place.longitude}`}>
                          Review submitted pin ({place.latitude}, {place.longitude})
                        </a>
                      ) : (
                        <p>No coordinates supplied for this submission.</p>
                      )}
                      <p>Type: {place.place_type}</p>
                      <p>Category: {place.category}</p>
                      <p>Activity: {place.primary_activity}</p>
                      <p>Season: {place.best_season}</p>
                      <p>Contributor: {place.contributor_name}</p>
                      <p>Estimated budget: ₹{place.estimated_budget}</p>
                    </div>

                    <p className="mb-6 leading-7 text-white/65">
                      {place.description}
                    </p>

                    {rejectId === place.id && (
                      <div className="mb-5">
                        <label className="mb-2 block text-sm">
                          Rejection reason
                        </label>
                        <textarea
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                          maxLength={500}
                          rows={3}
                          placeholder="Explain why this submission is rejected"
                          className="w-full rounded-xl border border-white/20 bg-[#10231d] p-4 text-white outline-none focus:border-[#d9f6a0]"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3">
                      <button
                        disabled={busyId !== null}
                        onClick={() => {
                          if (window.confirm("Approve this destination for public display?")) {
                            void reviewPlace(place.id, "approve");
                          }
                        }}
                        className="rounded-full bg-[#d9f6a0] px-7 py-3 font-semibold text-[#071713] disabled:opacity-50"
                      >
                        {busyId === place.id ? "Processing..." : "Approve"}
                      </button>

                      {rejectId === place.id ? (
                        <>
                          <button
                            disabled={busyId !== null}
                            onClick={() => void reviewPlace(place.id, "reject")}
                            className="rounded-full bg-red-500 px-7 py-3 font-semibold text-white disabled:opacity-50"
                          >
                            Confirm Rejection
                          </button>

                          <button
                            onClick={() => {
                              setRejectId(null);
                              setReason("");
                            }}
                            className="rounded-full border border-white/20 px-7 py-3"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          disabled={busyId !== null}
                          onClick={() => {
                            setRejectId(place.id);
                            setReason("");
                          }}
                          className="rounded-full border border-red-400/40 px-7 py-3 text-red-300 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {access === "checking" && (
          <p className="text-white/60">
            Verifying administrator access...
          </p>
        )}
      </div>
    </main>
  );
}
