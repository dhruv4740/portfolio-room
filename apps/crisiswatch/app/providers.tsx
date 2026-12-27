"use client";

import { useEffect } from "react";
import { GamificationProvider } from "./components/ui/gamification";
import { findPrepared } from "./lib/demo-claims";

const minutesAgo = (n: number) => new Date(Date.now() - n * 60000).toISOString();

const TRENDING = [
  { id: "demo-1", claim: "NASA confirms asteroid will hit Earth next year", verdict: "FALSE", confidence: 98, category: "tech", checked_count: 2847, checked_at: minutesAgo(30) },
  { id: "demo-2", claim: "New study shows coffee extends lifespan by 10 years", verdict: "MOSTLY_FALSE", confidence: 89, category: "health", checked_count: 1923, checked_at: minutesAgo(45) },
  { id: "demo-3", claim: "Government announces free WiFi for all citizens", verdict: "UNVERIFIABLE", confidence: 45, category: "politics", checked_count: 1456, checked_at: minutesAgo(60) },
  { id: "demo-4", claim: "Electric vehicles cause more pollution than diesel cars", verdict: "FALSE", confidence: 94, category: "climate", checked_count: 3201, checked_at: minutesAgo(90) },
  { id: "demo-5", claim: "AI will replace 50% of jobs by 2030", verdict: "MIXED", confidence: 62, category: "tech", checked_count: 2105, checked_at: minutesAgo(120) },
  { id: "demo-6", claim: "Drinking 8 glasses of water daily is essential for health", verdict: "MOSTLY_TRUE", confidence: 78, category: "health", checked_count: 1678, checked_at: minutesAgo(150) },
];

function installDemoBackend() {
  if (typeof window === "undefined" || (window as Window & { __crisiswatchDemo?: boolean }).__crisiswatchDemo) return;
  (window as Window & { __crisiswatchDemo?: boolean }).__crisiswatchDemo = true;
  const realFetch = window.fetch.bind(window);
  const wait = (value: unknown, ms = 160) => new Promise(resolve => setTimeout(() => resolve(value), ms));
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof Request ? input.url : input.toString();
    const path = new URL(url, window.location.origin).pathname;
    if (path === "/apps/crisiswatch/api/check" || path === "/api/check") {
      return wait(new Response(JSON.stringify({ status: "healthy", backend: true, demo: true }), { headers: { "Content-Type": "application/json" } })) as Promise<Response>;
    }
    if (path === "/apps/crisiswatch/api/trending" || path === "/api/trending") {
      const category = new URL(url, window.location.origin).searchParams.get("category") || "all";
      const claims = category === "all" ? TRENDING : TRENDING.filter(claim => claim.category === category);
      return wait(new Response(JSON.stringify({ claims, categories: ["politics", "health", "tech", "climate", "finance", "social"], total: claims.length }), { headers: { "Content-Type": "application/json" } })) as Promise<Response>;
    }
    return realFetch(input, init);
  };

  class DemoEventSource extends EventTarget {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSED = 2;
    readyState = DemoEventSource.CONNECTING;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: (() => void) | null = null;
    private timers: ReturnType<typeof setTimeout>[] = [];
    constructor(private url: string) {
      super();
      const claim = new URL(this.url, window.location.origin).searchParams.get("claim") || "";
      const found = findPrepared(claim);
      if (!found) return;
      const at = (ms: number, data: Record<string, unknown>) => this.timers.push(setTimeout(() => this.emit(data), ms));
      at(100, { type: "step", step: "extracting", message: "DEMO DATA: reading the claim..." });
      at(1100, { type: "step", step: "searching", message: "DEMO DATA: opening prepared sources..." });
      found.evidence.forEach((e, i) => {
        at(1200 + i * 700, { type: "source", status: "searching", source: e.source });
        at(1800 + i * 700, { type: "source", status: "found", source: e.source, count: 1 });
      });
      const after = 1800 + found.evidence.length * 700;
      at(after, { type: "step", step: "synthesizing", message: "DEMO DATA: comparing the claim with the sources..." });
      at(after + 900, { type: "step", step: "explaining", message: "DEMO DATA: writing the verdict..." });
      at(after + 1800, { type: "complete", result: { ...found, confidence: found.confidence / 100, claim_text: claim, sources_checked: found.evidence.length, processing_time_seconds: (after + 1800) / 1000 } });
    }
    private emit(data: Record<string, unknown>) {
      if (this.readyState === DemoEventSource.CLOSED) return;
      const event = new MessageEvent("message", { data: JSON.stringify(data) });
      this.dispatchEvent(event);
      this.onmessage?.(event);
    }
    close() { this.readyState = DemoEventSource.CLOSED; this.timers.forEach(clearTimeout); }
  }
  window.EventSource = DemoEventSource as unknown as typeof EventSource;
}

installDemoBackend();

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => installDemoBackend(), []);
  return <GamificationProvider>{children}</GamificationProvider>;
}
