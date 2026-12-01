"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { HeroInput } from "@/components/HeroInput";
import { AuditWorkspaceShell } from "@/components/AuditWorkspaceShell";
import type { SamplePreset } from "@/lib/sample-repos";
import type { AuditReport } from "@/types/audit";

export default function Home() {
  const [activeReport, setActiveReport] = useState<AuditReport | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStage, setScanStage] = useState(0);
  const lastReportRef = useRef<AuditReport | null>(null);

  const openReport = useCallback((newReport: AuditReport) => {
    lastReportRef.current = newReport;
    setIsScanning(false);
    setScanStage(0);
    setActiveReport(newReport);

    if (typeof window !== "undefined") {
      const repoSlug = `${newReport.owner}/${newReport.repoName}`;
      window.history.pushState(
        { auditRepo: repoSlug },
        "",
        `?repo=${encodeURIComponent(repoSlug)}`
      );
    }
  }, []);

  const handleReset = useCallback(() => {
    if (typeof window !== "undefined") {
      window.speechSynthesis?.cancel();
      if (window.location.search.includes("repo=")) {
        window.history.pushState(null, "", window.location.pathname);
      }
    }
    setIsScanning(false);
    setScanStage(0);
    setActiveReport(null);
  }, []);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const auditRepo = (event.state as { auditRepo?: string } | null)?.auditRepo;
      if (!auditRepo) {
        window.speechSynthesis?.cancel();
        setIsScanning(false);
        setScanStage(0);
        setActiveReport(null);
        return;
      }

      const cachedReport = lastReportRef.current;
      if (
        cachedReport &&
        `${cachedReport.owner}/${cachedReport.repoName}` === auditRepo
      ) {
        setIsScanning(false);
        setScanStage(0);
        setActiveReport(cachedReport);
      }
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
        {activeReport ? (
          <AuditWorkspaceShell report={activeReport} />
        ) : (
          <HeroInput
            isScanning={isScanning}
            scanStage={scanStage}
            onScanStateChange={handleScanStateChange}
            onAuditComplete={handleAuditComplete}
            onSelectPreset={handleSelectPreset}
          />
        )}
      </main>

      {!activeReport ? (
        <footer className="border-t border-[#E2E8F0] bg-white/60 py-4 text-center">
          <p className="font-mono text-xs text-[#64748B]">
            AegisLens • Built for SLAY HACKS 2026 • Zero-Retention Static &amp; Semantic Audit
          </p>
        </footer>
      ) : null}
    </div>
  );
}
