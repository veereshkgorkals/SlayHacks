"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { Navbar } from "@/components/Navbar";
import { HeroInput } from "@/components/HeroInput";
import { AuditWorkspaceShell } from "@/components/AuditWorkspaceShell";
import { SAMPLE_PRESETS, type SamplePreset } from "@/lib/sample-repos";
import type { AuditReport } from "@/types/audit";

const SESSION_REPORT_PREFIX = "aegislens:report:";
const memoryReportCache = new Map<string, AuditReport>();
const locationListeners = new Set<() => void>();

const emptySubscribe = () => () => {};

function getClientHydratedSnapshot(): boolean {
  return true;
}

function getServerHydratedSnapshot(): boolean {
  return false;
}

function notifyLocationChange(): void {
  for (const listener of locationListeners) {
    listener();
  }
}

function subscribeLocation(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  locationListeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    locationListeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function getClientRepoParam(): string | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("repo");
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function getServerRepoParam(): string | null {
  return null;
}

function saveReportToSession(report: AuditReport): void {
  if (typeof window === "undefined") return;
  try {
    const repoSlug = `${report.owner}/${report.repoName}`;
    window.sessionStorage.setItem(
      `${SESSION_REPORT_PREFIX}${repoSlug}`,
      JSON.stringify(report)
    );
  } catch {
    // Ignore storage quota or disabled storage errors
  }
}

function loadReportFromSession(repoSlug: string): AuditReport | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(
      `${SESSION_REPORT_PREFIX}${repoSlug}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuditReport;
    if (
      parsed &&
      typeof parsed.owner === "string" &&
      typeof parsed.repoName === "string" &&
      Array.isArray(parsed.nodes) &&
      Array.isArray(parsed.vulnerabilities)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function findSamplePresetReport(repoSlug: string): AuditReport | null {
  const normalized = repoSlug.trim().toLowerCase();
  const preset = SAMPLE_PRESETS.find(
    (item) =>
      `${item.report.owner}/${item.report.repoName}`.toLowerCase() ===
      normalized
  );
  return preset ? preset.report : null;
}

export default function Home() {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    getClientHydratedSnapshot,
    getServerHydratedSnapshot
  );
  const repoParam = useSyncExternalStore(
    subscribeLocation,
    getClientRepoParam,
    getServerRepoParam
  );
  const [isScanning, setIsScanning] = useState(false);
  const [scanStage, setScanStage] = useState(0);

  const activeReport = useMemo<AuditReport | null>(() => {
    if (!isHydrated || !repoParam) return null;
    return (
      loadReportFromSession(repoParam) ??
      findSamplePresetReport(repoParam) ??
      memoryReportCache.get(repoParam) ??
      null
    );
  }, [isHydrated, repoParam]);

  const prefillRepoUrl = useMemo<string | undefined>(() => {
    if (!isHydrated || !repoParam || activeReport) return undefined;
    return `https://github.com/${repoParam}`;
  }, [activeReport, isHydrated, repoParam]);

  useEffect(() => {
    if (!activeReport) return;
    const repoSlug = `${activeReport.owner}/${activeReport.repoName}`;
    memoryReportCache.set(repoSlug, activeReport);
    saveReportToSession(activeReport);
  }, [activeReport]);

  const openReport = useCallback((newReport: AuditReport) => {
    const repoSlug = `${newReport.owner}/${newReport.repoName}`;
    memoryReportCache.set(repoSlug, newReport);
    saveReportToSession(newReport);
    setIsScanning(false);
    setScanStage(0);

    if (typeof window !== "undefined") {
      const targetSearch = `?repo=${encodeURIComponent(repoSlug)}`;
      if (window.location.search === targetSearch) {
        window.history.replaceState({ auditRepo: repoSlug }, "", targetSearch);
      } else {
        window.history.pushState({ auditRepo: repoSlug }, "", targetSearch);
      }
      notifyLocationChange();
    }
  }, []);

  const handleReset = useCallback(() => {
    if (typeof window !== "undefined") {
      window.speechSynthesis?.cancel();
      if (window.location.search.includes("repo=")) {
        window.history.pushState(null, "", window.location.pathname);
      }
      notifyLocationChange();
    }
    setIsScanning(false);
    setScanStage(0);
  }, []);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const stateRepo = (event.state as { auditRepo?: string } | null)?.auditRepo;
      const urlRepo = new URLSearchParams(window.location.search).get("repo");
      if (!stateRepo && !urlRepo) {
        window.speechSynthesis?.cancel();
      }
      setIsScanning(false);
      setScanStage(0);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const handleSelectPreset = (preset: SamplePreset) => {
    openReport(preset.report);
  };

  const handleScanStateChange = (scanning: boolean, stage: number) => {
    setIsScanning(scanning);
    setScanStage(stage);
  };

  const handleAuditComplete = (report: AuditReport) => {
    openReport(report);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        hasActiveReport={Boolean(activeReport)}
        repoLabel={
          activeReport ? `${activeReport.owner}/${activeReport.repoName}` : undefined
        }
        onReset={handleReset}
      />

      <main className="flex-1">
        {!isHydrated ? (
          <div className="min-h-[60vh]" aria-busy="true" />
        ) : activeReport ? (
          <AuditWorkspaceShell report={activeReport} />
        ) : (
          <HeroInput
            key={prefillRepoUrl ?? "default"}
            initialRepoUrl={prefillRepoUrl}
            isScanning={isScanning}
            scanStage={scanStage}
            onScanStateChange={handleScanStateChange}
            onAuditComplete={handleAuditComplete}
            onSelectPreset={handleSelectPreset}
          />
        )}
      </main>

      {isHydrated && !activeReport ? (
        <footer className="border-t border-[#E2E8F0] bg-white/60 py-4 text-center">
          <p className="font-mono text-xs text-[#64748B]">
            AegisLens • Built for SLAY HACKS 2026 • Zero-Retention Static &amp; Semantic Audit
          </p>
        </footer>
      ) : null}
    </div>
  );
}
