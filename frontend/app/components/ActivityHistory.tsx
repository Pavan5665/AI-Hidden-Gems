"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authenticatedFetch, API_URL } from "../api-config";

type Activity = {
  id: number; name: string; email: string; action: string; created_at: string;
  details: { destination?: string; budget?: number; duration?: number; activity?: string; month?: string; destination_type?: string };
};
type Submission = {
  id: number; destination: string; contributor_name?: string;
  approval_status: string; created_at: string; rejection_reason?: string; unread?: boolean;
};

const contributorBadges = [
  { minimum: 1, name: "First Discovery" },
  { minimum: 5, name: "Community Explorer" },
  { minimum: 10, name: "Local Guide" },
];

function time(value: string) {
  const utc = /Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : value.replace(" ", "T") + "Z";
  return new Date(utc).toLocaleString();
}

export default function ActivityHistory({ admin = false }: { admin?: boolean }) {
  const [items, setItems] = useState<Activity[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [unread, setUnread] = useState(0);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [marking, setMarking] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await authenticatedFetch(
        `${API_URL}/${admin ? "admin/activity" : "activity/me"}?limit=30&offset=${offset}`,
        { cache: "no-store" },
      );
      if (response.status === 403) throw new Error("Administrator access is required.");
      if (!response.ok) throw new Error("Unable to load history. Please retry.");
      const data = await response.json();
      setItems(data.results);
      setTotal(data.total);
      if (admin) {
        const alerts = await authenticatedFetch(`${API_URL}/admin/notifications`, { cache: "no-store" });
        if (!alerts.ok) throw new Error("Unable to load notifications.");
        const notifications = await alerts.json();
        setSubmissions(notifications.results);
        setUnread(notifications.unread);
      } else {
        setSubmissions(data.submissions || []);
        setApprovedCount(data.approved_contribution_count);
      }
      setError("");
      setLoaded(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load history.");
    }
  }, [admin, offset]);

  useEffect(() => {
    const initial = setTimeout(() => { void load(); }, 0);
    const interval = setInterval(() => { if (!document.hidden) void load(); }, 15000);
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, [load]);

  async function markRead() {
    setMarking(true);
    try {
      const response = await authenticatedFetch(`${API_URL}/admin/notifications/read`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ through_id: Math.max(0, ...submissions.map(item => item.id)) }),
      });
      if (!response.ok) throw new Error("Could not mark notifications as read.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Please retry.");
    } finally { setMarking(false); }
  }

  return (
    <main className="min-h-screen bg-[#10271f] px-5 py-10 text-[#f4f1e5] md:px-12">
      <div className="mx-auto max-w-6xl">
        <nav className="mb-10 flex flex-wrap gap-6 text-sm text-[#d5eea0]">
          <Link href="/">← Discovery</Link>
          {admin && <Link href="/admin">Review submissions ↗</Link>}
          <button type="button" onClick={() => void load()}>Refresh</button>
        </nav>
        <h1 className="font-serif text-4xl md:text-6xl">{admin ? "Activity & notifications" : "My history"}</h1>
        <p className="mt-4 max-w-3xl text-sm leading-6 text-white/65">
          {admin ? "Signed-in users’ recorded visits, trip searches and place selections. New submissions appear below."
            : "Your recorded visits, trip searches, selected places and submissions. Administrators can also view this activity."}
          {" "}History starts when this feature is enabled. This page refreshes every 15 seconds.
        </p>
        {error && <p role="alert" className="mt-6 rounded-xl bg-red-950/50 p-4 text-red-200">{error}</p>}
        {!loaded && !error && <p role="status" className="mt-8">Loading history...</p>}
        {loaded && <>
          <section className="mt-10 rounded-2xl border border-white/15 bg-white/5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-serif text-2xl">{admin ? `Submissions · ${unread} unread` : "My submissions"}</h2>
              {admin && unread > 0 && <button disabled={marking} onClick={() => void markRead()} className="rounded-full bg-[#d5eea0] px-5 py-2 text-sm font-bold text-[#173026]">Mark displayed notifications read</button>}
            </div>
            {!admin && (
              <div className="mt-4 rounded-xl bg-white/5 p-4">
                <p className="text-sm font-semibold">{approvedCount} approved {approvedCount === 1 ? "contribution" : "contributions"}</p>
                <ul aria-label="Contributor badges" className="mt-3 flex flex-wrap gap-2">
                  {contributorBadges.map(({ minimum, name }) => (
                    <li key={name} className={`rounded-full px-3 py-1 text-xs ${approvedCount >= minimum ? "bg-[#d5eea0] font-bold text-[#173026]" : "border border-white/20 text-white/65"}`}>
                      {name} · {approvedCount >= minimum ? "Earned" : `${minimum} approvals`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-2 text-xs text-white/50">Latest 100 submissions</p>
            {submissions.length === 0 && <p className="mt-5 text-white/65">No submissions yet.</p>}
            <ul className="mt-4 divide-y divide-white/10">
              {submissions.map(item => <li key={item.id} className="py-4">
                <p className="font-semibold">{item.unread && <span className="mr-2 text-[#d5eea0]">●</span>}{item.destination}</p>
                <p className="mt-1 text-sm text-white/60">{admin && `${item.contributor_name || "Earlier contributor"} · `}{item.approval_status} · {time(item.created_at)}</p>
                {item.rejection_reason && <p className="mt-2 text-sm">{item.rejection_reason}</p>}
              </li>)}
            </ul>
          </section>
          <section className="mt-10">
            <h2 className="font-serif text-2xl">Activity history</h2>
            {items.length === 0 && <p className="mt-5 text-white/65">No recorded activity yet.</p>}
            <ol className="mt-4 divide-y divide-white/15">
              {items.map(item => <li key={item.id} className="py-5">
                <div className="flex flex-wrap justify-between gap-3">
                  <p className="font-semibold capitalize">{item.action}{item.details.destination ? ` · ${item.details.destination}` : ""}</p>
                  <time className="text-xs text-white/55">{time(item.created_at)}</time>
                </div>
                {admin && <p className="mt-1 break-words text-sm text-[#d5eea0]">{item.name} · {item.email}</p>}
                {item.action === "search" && <p className="mt-2 text-sm text-white/65">
                  ₹{item.details.budget?.toLocaleString("en-IN")} · {item.details.duration} days · {item.details.activity} · {item.details.month} · {item.details.destination_type}
                </p>}
              </li>)}
            </ol>
            <div className="mt-6 flex items-center gap-5 text-sm">
              <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 30))} className="disabled:opacity-30">← Previous</button>
              <span>{total ? offset + 1 : 0}–{Math.min(offset + 30, total)} of {total}</span>
              <button disabled={offset + 30 >= total} onClick={() => setOffset(offset + 30)} className="disabled:opacity-30">Next →</button>
            </div>
          </section>
        </>}
      </div>
    </main>
  );
}
