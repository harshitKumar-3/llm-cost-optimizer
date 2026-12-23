"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

function LeadCaptureSkeleton() {
  return (
    <section
      id="lead-capture"
      aria-label="Loading workload optimization review form"
      className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="space-y-2">
        <div className="h-4 w-56 rounded bg-slate-100" />
        <div className="h-3 w-80 max-w-full rounded bg-slate-100" />
      </div>
      <div className="mt-5 h-56 animate-pulse rounded-lg bg-slate-50" />
    </section>
  );
}

const DynamicLeadCaptureCard = dynamic(
  () =>
    import("@/components/lead/lead-capture-card").then(
      (mod) => mod.LeadCaptureCard,
    ),
  {
    ssr: false,
    loading: () => <LeadCaptureSkeleton />,
  },
);

interface LazyLeadCaptureCardProps {
  databaseConfigured: boolean;
}

export function LazyLeadCaptureCard({
  databaseConfigured,
}: LazyLeadCaptureCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) {
      return;
    }

    const handleHashChange = () => {
      if (window.location.hash === "#lead-capture") {
        setShouldLoad(true);
      }
    };

    window.addEventListener("hashchange", handleHashChange);

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setShouldLoad(true));
      return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("hashchange", handleHashChange);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, [shouldLoad]);

  if (shouldLoad) {
    return <DynamicLeadCaptureCard databaseConfigured={databaseConfigured} />;
  }

  return (
    <div ref={containerRef}>
      <LeadCaptureSkeleton />
    </div>
  );
}
