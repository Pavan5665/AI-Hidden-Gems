"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ACCESS_TOKEN_KEY, API_URL } from "../api-config";

export default function SubmissionNotifications() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      const token = localStorage.getItem(ACCESS_TOKEN_KEY);
      if (!token) return;
      try {
        const response = await fetch(`${API_URL}/admin/notifications`, {
          headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        if (active) setCount(data.unread);
      } catch { /* Keep the most recent notification count during an outage. */ }
    }
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 15000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  return (
    <Link href="/admin/activity" className="my-4 block rounded-xl border border-[#a6bf70]/40 bg-[#d9f6a0]/10 p-4 text-sm text-[#d9f6a0]">
      <span role="status" aria-live="polite">{count === null ? "Submission notifications" : `${count} unread submission notifications`}</span> ↗
    </Link>
  );
}
