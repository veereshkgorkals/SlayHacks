"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Check,
  FileCode2,
  Gauge,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  ArchEdgeData,
  ArchLayer,
  ArchNodeData,
  AuditReport,
  Severity,
  VulnerabilityItem,
  WalkthroughScene,
} from "@/types/audit";
import { cn } from "@/lib/utils";

type SceneKind = "overview" | "architecture" | "dataflow" | "risk" | "hardening";

interface NarrationToken {
  text: string;
  start: number;
  end: number;
  isWord: boolean;
}

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const;

const SEVERITY_PRIORITY: Record<Severity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function resolveSceneKind(scene: WalkthroughScene): SceneKind {
  const badge = scene.badge.toUpperCase().trim();
  if (badge === "WHAT IT DOES") return "overview";
  if (badge === "ARCHITECTURE") return "architecture";
  if (badge === "DATA FLOW") return "dataflow";
  if (badge === "KEY RISK") return "risk";
  if (badge === "HARDENING") return "hardening";

  switch (scene.sceneNumber) {
    case 1:
      return "overview";
    case 2:
      return "architecture";
    case 3:
      return "dataflow";
    case 4:
      return "risk";
    case 5:
      return "hardening";
    default:
      return "overview";
  }
}

function tokenizeNarration(text: string): NarrationToken[] {
  const tokens: NarrationToken[] = [];
  const regex = /\S+|\s+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const tokenText = match[0];
    tokens.push({
      text: tokenText,
      start: match.index,
      end: match.index + tokenText.length,
      isWord: /\S/.test(tokenText),
    });
  }
  return tokens;
}

function pickTopVulnerability(
  vulnerabilities: VulnerabilityItem[]
): VulnerabilityItem | undefined {
  if (vulnerabilities.length === 0) return undefined;
  return [...vulnerabilities].sort(
    (a, b) => SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity]
  )[0];
}

function getFileContextNote(report: AuditReport, filePath: string): string {
  const matchedNode = report.nodes.find((node) => node.filePath === filePath);
  if (matchedNode) {
    return `${matchedNode.layer} · ${matchedNode.summary}`;
  }
  const matchedVuln = report.vulnerabilities.find(
    (vuln) => vuln.filePath === filePath
  );
  if (matchedVuln) {
    return `${matchedVuln.severity} (${matchedVuln.lineRange}) · ${matchedVuln.title}`;
  }
  return "Referenced source path in walkthrough specification";
}

interface SceneStageProps {
  scene: WalkthroughScene;
  report: AuditReport;
  sceneProgress: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  selectedFile: string | null;
  onSelectFile: (filePath: string) => void;
}

function SceneOverviewStage({
  scene,
  report,
  selectedFile,
  onSelectFile,
}: SceneStageProps) {
  const capabilities = scene.visualPoints.slice(0, 3);

  return (
    <div className="grid grid-cols-1 divide-y divide-[#27272A] overflow-hidden rounded-lg border border-[#27272A] bg-[#121215] md:grid-cols-12 md:divide-x md:divide-y-0">
      {/* Left Column: Specification Header, Headline & File Tabs */}
      <div className="flex flex-col justify-between gap-4 p-5 md:col-span-6">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
              SYSTEM SPECIFICATION
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
              {report.stats.totalFiles} FILES · {report.nodes.length} NODES
            </span>
          </div>

          <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-xl">
            {scene.visualHeadline}
          </h2>
        </div>

        {/* Inspected File Chips as 1px Monospace Tabs */}
        {scene.highlightedFiles.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
              INSPECTED FILES
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {scene.highlightedFiles.map((filePath) => {
                const isSelected = selectedFile === filePath;
                return (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => onSelectFile(filePath)}
                    aria-pressed={isSelected}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors duration-[180ms]",
                      isSelected
                        ? "border-[#FAFAFA]/50 bg-[#18181B] text-[#FAFAFA]"
                        : "border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                    )}
                  >
                    <FileCode2 className="h-3 w-3 shrink-0 text-[#71717A]" />
                    <span className="max-w-[230px] truncate sm:max-w-none">
                      {filePath}
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedFile && scene.highlightedFiles.includes(selectedFile) ? (
              <div className="truncate rounded-md border border-[#27272A] bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA]">
                {getFileContextNote(report, selectedFile)}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Right Column: Hairline-Divided Numbered Capability Rows */}
      <div className="flex flex-col divide-y divide-[#27272A] md:col-span-6">
        {capabilities.map((point, idx) => (
          <motion.div
            key={point}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.18,
              delay: 0.05 * idx,
              ease: EDITORIAL_EASE,
            }}
            className="flex flex-1 items-start gap-3.5 px-5 py-4"
          >
            <span className="mt-0.5 shrink-0 font-mono text-xs font-medium tabular-nums text-[#71717A]">
              {String(idx + 1).padStart(2, "0")}
            </span>
            <p className="text-xs leading-relaxed text-[#FAFAFA] sm:text-[13px]">
              {point}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function SceneArchitectureStage({
  scene,
  report,
  isPlaying,
  speed,
}: SceneStageProps) {
  const entryNode = report.nodes[0];
  const exitNode =
    report.nodes.length > 1 ? report.nodes[report.nodes.length - 1] : undefined;

  const sourceLabel = scene.flowFrom ?? entryNode?.label ?? "Frontend Ingress";
  const targetLabel =
    scene.flowTo ?? exitNode?.label ?? "Backend & Data Layer";

  const sourceSub =
    entryNode?.filePath ?? scene.highlightedFiles[0] ?? "Entrypoint";
  const targetSub =
    exitNode?.filePath ??
    scene.highlightedFiles[scene.highlightedFiles.length - 1] ??
    "Persistence";

  const protocolLabel = report.edges[0]?.protocol ?? "HTTPS / RPC";

  return (
    <div className="flex flex-col gap-3.5">
      <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-xl">
        {scene.visualHeadline}
      </h2>

      {/* Deterministic Horizontal System Schematic */}
      <div className="grid grid-cols-1 items-center gap-3 rounded-lg border border-[#27272A] bg-[#121215] p-4 md:grid-cols-[minmax(0,1fr)_170px_minmax(0,1fr)]">
        {/* Source Node */}
        <motion.div
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
          className="flex flex-col gap-1 rounded-md border border-[#27272A] bg-[#09090B] px-3.5 py-3"
        >
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
            {entryNode?.layer ?? "ENTRY LAYER"}
          </span>
          <span className="truncate text-sm font-medium text-[#FAFAFA]">
            {sourceLabel}
          </span>
          <span className="truncate font-mono text-[11px] text-[#A1A1AA]">
            {sourceSub}
          </span>
        </motion.div>

        {/* Crisp 1px SVG Connector + Traveling #FAFAFA Dot */}
        <div className="flex flex-col items-center justify-center">
          <div className="hidden w-full flex-col items-center md:flex">
            <span className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
              {protocolLabel}
            </span>
            <svg
              viewBox="0 0 170 24"
              className="h-6 w-full overflow-visible"
              aria-hidden="true"
            >
              <line
                x1="4"
                y1="12"
                x2="158"
                y2="12"
                stroke="#27272A"
                strokeWidth="1"
              />
              <line
                x1="4"
                y1="12"
                x2="158"
                y2="12"
                stroke="#52525B"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <polygon points="157,8 166,12 157,16" fill="#A1A1AA" />
              <motion.circle
                cy="12"
                r="2.75"
                fill="#FAFAFA"
                animate={
                  isPlaying
                    ? { cx: [8, 154], opacity: [0.35, 1, 1, 0.35] }
                    : { cx: 82, opacity: 0.85 }
                }
                transition={{
                  repeat: Infinity,
                  duration: 1.8 / speed,
                  ease: "linear",
                }}
              />
            </svg>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] text-[#A1A1AA] md:hidden">
            <span>{protocolLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#FAFAFA]" />
          </div>
        </div>

        {/* Target Node */}
        <motion.div
          initial={{ opacity: 0, x: 6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.18, delay: 0.05, ease: EDITORIAL_EASE }}
          className="flex flex-col gap-1 rounded-md border border-[#27272A] bg-[#09090B] px-3.5 py-3"
        >
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
            {exitNode?.layer ?? "TARGET LAYER"}
          </span>
          <span className="truncate text-sm font-medium text-[#FAFAFA]">
            {targetLabel}
          </span>
          <span className="truncate font-mono text-[11px] text-[#A1A1AA]">
            {targetSub}
          </span>
        </motion.div>
      </div>

      {/* 3-Column Hairline Architectural Summary Grid */}
      <div className="grid grid-cols-1 divide-y divide-[#27272A] overflow-hidden rounded-md border border-[#27272A] bg-[#121215] md:grid-cols-3 md:divide-x md:divide-y-0">
        {scene.visualPoints.slice(0, 3).map((point, idx) => {
          const pairedFile = scene.highlightedFiles[idx];
          return (
            <motion.div
              key={point}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.18,
                delay: 0.05 * idx,
                ease: EDITORIAL_EASE,
              }}
              className="flex flex-col justify-between gap-2.5 p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-[#71717A]">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <p className="text-xs leading-relaxed text-[#FAFAFA]">
                  {point}
                </p>
              </div>
              {pairedFile ? (
                <div className="inline-flex items-center gap-1.5 truncate font-mono text-[11px] text-[#A1A1AA]">
                  <FileCode2 className="h-3 w-3 shrink-0 text-[#71717A]" />
                  <span className="truncate">{pairedFile}</span>
                </div>
              ) : null}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function SceneDataFlowStage({ scene, sceneProgress }: SceneStageProps) {
  const stages = scene.visualPoints.slice(0, 3);
  const thresholds = [0, 33, 66];

  return (
    <div className="flex flex-col gap-3.5">
      <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-xl">
        {scene.visualHeadline}
      </h2>

      {/* Horizontal 3-Stage Sequential Execution Trace */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {stages.map((stageText, idx) => {
          const threshold = thresholds[idx] ?? idx * 33;
          const nextThreshold = thresholds[idx + 1] ?? 99;
          const isLit = sceneProgress >= threshold;
          const isActive =
            sceneProgress >= threshold && sceneProgress < nextThreshold;
          const isCompleted = sceneProgress >= nextThreshold;
          const pairedFile = scene.highlightedFiles[idx];

          return (
            <motion.div
              key={stageText}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.18,
                delay: 0.05 * idx,
                ease: EDITORIAL_EASE,
              }}
              className="flex flex-col gap-2"
            >
              <div
                className={cn(
                  "flex flex-1 flex-col justify-between gap-3 rounded-md border border-[#27272A] bg-[#121215] p-4 transition-colors duration-[180ms]",
                  isLit ? "border-t-2 border-t-[#FAFAFA]" : "border-t-2 border-t-[#27272A]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "font-mono text-[11px] font-medium tabular-nums",
                      isLit ? "text-[#FAFAFA]" : "text-[#71717A]"
                    )}
                  >
                    STEP {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[10px] uppercase tracking-wider",
                      isActive
                        ? "text-[#FAFAFA]"
                        : isCompleted
                        ? "text-[#10B981]"
                        : "text-[#71717A]"
                    )}
                  >
                    {isActive ? "ACTIVE" : isCompleted ? "TRACED" : "QUEUED"}
                  </span>
                </div>

                <p
                  className={cn(
                    "text-xs leading-relaxed sm:text-[13px]",
                    isLit ? "text-[#FAFAFA]" : "text-[#A1A1AA]"
                  )}
                >
                  {stageText}
                </p>
              </div>

              {pairedFile ? (
                <div
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 font-mono text-[11px] transition-colors duration-[180ms]",
                    isLit ? "text-[#FAFAFA]" : "text-[#71717A]"
                  )}
                >
                  <FileCode2 className="h-3 w-3 shrink-0 text-[#71717A]" />
                  <span className="truncate">{pairedFile}</span>
                </div>
              ) : null}
            </motion.div>
          );
        })}
      </div>

      {scene.highlightedFiles.length > stages.length ? (
        <div className="flex flex-wrap items-center gap-2">
          {scene.highlightedFiles.slice(stages.length).map((filePath) => (
            <span
              key={filePath}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#27272A] bg-[#121215] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA]"
            >
              <FileCode2 className="h-3 w-3 shrink-0 text-[#71717A]" />
              <span className="max-w-[240px] truncate sm:max-w-none">
                {filePath}
              </span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SceneRiskStage({ scene, report }: SceneStageProps) {
  const topVuln = pickTopVulnerability(report.vulnerabilities);
  const advisoryFiles =
    scene.highlightedFiles.length > 0
      ? scene.highlightedFiles
      : topVuln
      ? [topVuln.filePath]
      : [];

  return (
    <div className="overflow-hidden rounded-lg border border-[#EF4444]/40 border-l-4 border-l-[#EF4444] bg-[#121215]">
      {/* Top Advisory Metadata Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A] bg-[#0C0C0E] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#EF4444]">
            ADVISORY // HIGH-PRIORITY EXPOSURE
          </span>
          {topVuln ? (
            <span className="rounded border border-[#27272A] bg-[#121215] px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
              {topVuln.severity} · {topVuln.category}
            </span>
          ) : null}
        </div>

        {advisoryFiles.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {advisoryFiles.slice(0, 2).map((filePath) => {
              const lineHint =
                topVuln && topVuln.filePath === filePath
                  ? ` (${topVuln.lineRange})`
                  : "";
              return (
                <span
                  key={filePath}
                  className="inline-flex items-center gap-1.5 rounded border border-[#27272A] bg-[#09090B] px-2 py-0.5 font-mono text-[11px] text-[#FAFAFA]"
                >
                  <FileCode2 className="h-3 w-3 shrink-0 text-[#EF4444]" />
                  <span className="max-w-[210px] truncate sm:max-w-none">
                    {filePath}
                    {lineHint}
                  </span>
                </span>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Advisory Body */}
      <div className="flex flex-col gap-3.5 p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-xl">
          {scene.visualHeadline}
        </h2>

        {/* Structured Attack-Surface Breakdown Rows */}
        <div className="divide-y divide-[#27272A] rounded-md border border-[#27272A] bg-[#09090B]">
          {scene.visualPoints.slice(0, 3).map((point, idx) => (
            <motion.div
              key={point}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.18,
                delay: 0.05 * idx,
                ease: EDITORIAL_EASE,
              }}
              className="flex items-start gap-3 px-3.5 py-2.5"
            >
              <span className="mt-0.5 shrink-0 font-mono text-[11px] font-medium tabular-nums text-[#F59E0B]">
                EXP-{String(idx + 1).padStart(2, "0")}
              </span>
              <p className="text-xs leading-relaxed text-[#FAFAFA] sm:text-[13px]">
                {point}
              </p>
            </motion.div>
          ))}
        </div>

        {/* Optional Remaining Files + Flow Metadata */}
        {advisoryFiles.length > 2 || (scene.flowFrom && scene.flowTo) ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {advisoryFiles.slice(2).map((filePath) => (
                <span
                  key={filePath}
                  className="inline-flex items-center gap-1.5 rounded border border-[#27272A] bg-[#09090B] px-2 py-0.5 font-mono text-[11px] text-[#A1A1AA]"
                >
                  <FileCode2 className="h-3 w-3 shrink-0 text-[#71717A]" />
                  <span>{filePath}</span>
                </span>
              ))}
            </div>
            {scene.flowFrom && scene.flowTo ? (
              <span className="font-mono text-[11px] text-[#A1A1AA]">
                PATH: {scene.flowFrom} → {scene.flowTo}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SceneHardeningStage({ scene, report, sceneProgress }: SceneStageProps) {
  const baselineScore = Math.max(0, Math.min(100, report.securityScore));
  const targetScore = Math.max(95, Math.min(99, baselineScore + 60));
  const recoveryRatio = Math.min(1, Math.max(0, sceneProgress / 80));
  const displayedScore = Math.round(
    baselineScore + (targetScore - baselineScore) * recoveryRatio
  );

  return (
    <div className="flex flex-col gap-3.5">
      <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-xl">
        {scene.visualHeadline}
      </h2>

      {/* 2-Panel Engineering Verification Table */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        {/* Left Panel: Posture Delta Card */}
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
          className="flex flex-col justify-between gap-4 rounded-md border border-[#27272A] bg-[#121215] p-4 md:col-span-5"
        >
          <div className="flex flex-col gap-3">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#A1A1AA]">
              POSTURE DELTA
            </span>

            <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-wider text-[#71717A]">
                  Baseline
                </span>
                <span className="text-lg font-medium text-[#A1A1AA]">
                  {baselineScore} / 100
                </span>
              </div>

              <ArrowRight className="h-4 w-4 shrink-0 text-[#71717A]" />

              <div className="flex flex-col text-right">
                <span className="text-[10px] uppercase tracking-wider text-[#10B981]">
                  Hardened Target
                </span>
                <span className="text-lg font-semibold text-[#10B981]">
                  95+ / 100
                </span>
              </div>
            </div>

            {/* Clean 4px Emerald Progress Bar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                <span className="text-[#A1A1AA]">Projected Verification</span>
                <span className="font-semibold text-[#FAFAFA]">
                  {displayedScore} / 100
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-sm bg-[#27272A]">
                <div
                  className="h-full bg-[#10B981] transition-[width] duration-150 ease-out"
                  style={{ width: `${displayedScore}%` }}
                />
              </div>
            </div>
          </div>

          {scene.highlightedFiles.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#27272A] pt-3">
              {scene.highlightedFiles.map((filePath) => (
                <span
                  key={filePath}
                  className="inline-flex items-center gap-1.5 rounded border border-[#27272A] bg-[#09090B] px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA]"
                >
                  <FileCode2 className="h-3 w-3 shrink-0 text-[#10B981]" />
                  <span className="max-w-[180px] truncate">{filePath}</span>
                </span>
              ))}
            </div>
          ) : null}
        </motion.div>

        {/* Right Panel: Hairline-Divided Remediation Checklist */}
        <div className="flex flex-col divide-y divide-[#27272A] overflow-hidden rounded-md border border-[#27272A] bg-[#121215] md:col-span-7">
          {scene.visualPoints.slice(0, 3).map((point, idx) => {
            const isChecked = sceneProgress >= idx * 24;
            return (
              <motion.div
                key={point}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.18,
                  delay: 0.05 * idx,
                  ease: EDITORIAL_EASE,
                }}
                className="flex flex-1 items-start gap-3 px-4 py-3.5"
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors duration-[180ms]",
                    isChecked
                      ? "border-[#10B981] bg-[#10B981]/10 text-[#10B981]"
                      : "border-[#27272A] bg-[#09090B] text-transparent"
                  )}
                >
                  <Check className="h-3 w-3 stroke-[1.75]" />
                </span>
                <p
                  className={cn(
                    "text-xs leading-relaxed transition-colors duration-[180ms] sm:text-[13px]",
                    isChecked ? "text-[#FAFAFA]" : "text-[#A1A1AA]"
                  )}
                >
                  {point}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function KineticSubtitleBar({
  sceneNumber,
  narration,
  activeCharIndex,
  isPlaying,
  isFinished,
}: {
  sceneNumber: number;
  narration: string;
  activeCharIndex: number;
  isPlaying: boolean;
  isFinished: boolean;
}) {
  const tokens = useMemo(() => tokenizeNarration(narration), [narration]);

  let currentWordIndex = -1;
  if (!isFinished && (isPlaying || activeCharIndex > 0)) {
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (!token.isWord) continue;
      if (activeCharIndex >= token.start && activeCharIndex < token.end) {
        currentWordIndex = i;
        break;
      }
      if (token.start <= activeCharIndex) {
        currentWordIndex = i;
      }
    }
  }

  return (
    <div className="border-b border-[#27272A] px-4 py-2.5 sm:px-6">
      <AnimatePresence mode="wait">
        <motion.p
          key={`caption-${sceneNumber}`}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -3 }}
          transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
          className="mx-auto max-w-4xl text-center text-xs leading-relaxed sm:text-[13px]"
        >
          {tokens.map((token, idx) => {
            if (!token.isWord) {
              return <span key={`ws-${idx}`}>{token.text}</span>;
            }
            if (isFinished || currentWordIndex === -1) {
              return (
                <span key={`w-${idx}`} className="text-[#FAFAFA]">
                  {token.text}
                </span>
              );
            }
            const isActiveOrSpoken = idx <= currentWordIndex;
            const isCurrent = idx === currentWordIndex;
            return (
              <span
                key={`w-${idx}`}
                className={cn(
                  "transition-colors duration-150",
                  isCurrent
                    ? "text-[#FAFAFA] underline decoration-[#52525B] decoration-1 underline-offset-4"
                    : isActiveOrSpoken
                    ? "text-[#FAFAFA]"
                    : "text-[#71717A]"
                )}
              >
                {token.text}
              </span>
            );
          })}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

interface RepoVideoExplainerProps {
  report: AuditReport;
}

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;
type PlaybackSpeed = (typeof SPEED_OPTIONS)[number];

const emptySubscribe = () => () => {};

function getSpeechSupportSnapshot(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

function getServerSpeechSupportSnapshot(): boolean {
  return false;
}

function cancelActiveSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Generates a 3-scene fallback storyboard when an audit report has no walkthrough array.
 */
function buildFallbackWalkthrough(report: AuditReport): WalkthroughScene[] {
  const uniqueNodeFiles = Array.from(
    new Set(report.nodes.map((node) => node.filePath).filter(Boolean))
  ).slice(0, 3);

  const uniqueVulnFiles = Array.from(
    new Set(report.vulnerabilities.map((vuln) => vuln.filePath).filter(Boolean))
  ).slice(0, 3);

  const topVuln = report.vulnerabilities[0];
  const entryNode = report.nodes[0];
  const exitNode =
    report.nodes.length > 1 ? report.nodes[report.nodes.length - 1] : undefined;

  return [
    {
      sceneNumber: 1,
      title: "Repository Overview",
      badge: "WHAT IT DOES",
      narration:
        report.summary ||
        `This repository (${report.owner}/${report.repoName}) implements an interconnected application spanning ${report.stats.totalFiles} source files.`,
      visualHeadline: `${report.owner}/${report.repoName} Overview`,
      visualPoints: [
        `${report.stats.totalFiles} repository files analyzed across ${report.nodes.length} mapped components`,
        `Current security posture score: ${report.securityScore} / 100`,
        `${report.vulnerabilities.length} security findings surfaced for review`,
      ],
      highlightedFiles:
        uniqueNodeFiles.length > 0 ? uniqueNodeFiles : ["README.md"],
      durationSeconds: 9,
    },
    {
      sceneNumber: 2,
      title: "System Architecture",
      badge: "ARCHITECTURE",
      narration: `Execution flows across ${report.nodes.length} mapped architectural nodes and ${report.edges.length} directed connections. Components span entry interfaces, backend routes, and downstream storage or external services.`,
      visualHeadline: "Mapped System Components & Boundaries",
      visualPoints:
        report.nodes.length > 0
          ? report.nodes
              .slice(0, 3)
              .map((node) => `${node.label}: ${node.summary}`)
          : [
              "Frontend and API entrypoints mapped from repository structure",
              "Service and persistence dependencies traced across layers",
            ],
      highlightedFiles:
        uniqueNodeFiles.length > 0 ? uniqueNodeFiles : ["src/app/page.tsx"],
      ...(entryNode ? { flowFrom: entryNode.label } : {}),
      ...(exitNode ? { flowTo: exitNode.label } : {}),
      durationSeconds: 9,
    },
    {
      sceneNumber: 3,
      title: topVuln ? topVuln.title : "Security Posture Summary",
      badge: topVuln ? "KEY RISK" : "HARDENING",
      narration: topVuln
        ? `${topVuln.severity} severity finding in ${topVuln.filePath}: ${topVuln.description}`
        : "No high-severity vulnerabilities were flagged in the analyzed files. Continue enforcing least-privilege access and input validation before shipping.",
      visualHeadline: topVuln
        ? `${topVuln.severity}: ${topVuln.title}`
        : "Hardened Baseline Verification",
      visualPoints:
        report.vulnerabilities.length > 0
          ? report.vulnerabilities
              .slice(0, 3)
              .map((vuln) => `[${vuln.severity}] ${vuln.title}`)
          : [
              "Keep secrets server-side and validate all external inputs",
              "Re-run AegisLens after major dependency or route updates",
            ],
      highlightedFiles:
        uniqueVulnFiles.length > 0
          ? uniqueVulnFiles
          : uniqueNodeFiles.length > 0
          ? uniqueNodeFiles
          : ["src/app/page.tsx"],
      durationSeconds: 9,
    },
  ];
}

export function RepoVideoExplainer({ report }: RepoVideoExplainerProps) {
  const scenes = useMemo(() => {
    if (report.walkthrough && report.walkthrough.length > 0) {
      return report.walkthrough;
    }
    return buildFallbackWalkthrough(report);
  }, [report]);

  const speechSupported = useSyncExternalStore(
    emptySubscribe,
    getSpeechSupportSnapshot,
    getServerSpeechSupportSnapshot
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [sceneProgress, setSceneProgress] = useState(0);
  const [charOffset, setCharOffset] = useState(0);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [speechUnavailableForRun, setSpeechUnavailableForRun] = useState(false);

  const safeIndex = Math.min(currentIndex, Math.max(0, scenes.length - 1));
  const activeScene = scenes[safeIndex];
  const isFinished =
    !isPlaying && safeIndex === scenes.length - 1 && sceneProgress >= 100;
  const canSpeak = speechSupported && !isMuted && !speechUnavailableForRun;

  const pausedRef = useRef<boolean>(false);
  const charOffsetRef = useRef<number>(0);
  const progressRef = useRef<number>(0);
  const boundaryPctRef = useRef<number>(0);
  const boundaryFiredRef = useRef<boolean>(false);
  const speedAtPauseRef = useRef<PlaybackSpeed | null>(null);
  const intervalRef = useRef<number | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechRunIdRef = useRef<number>(0);

  const isPlayingRef = useRef<boolean>(isPlaying);
  const canSpeakRef = useRef<boolean>(canSpeak);
  const speedRef = useRef<PlaybackSpeed>(speed);
  const scenesLengthRef = useRef<number>(scenes.length);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    canSpeakRef.current = canSpeak;
  }, [canSpeak]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    scenesLengthRef.current = scenes.length;
  }, [scenes.length]);

  const clearProgressInterval = useCallback(() => {
    if (intervalRef.current !== null && typeof window !== "undefined") {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const stopSpeech = useCallback(() => {
    speechRunIdRef.current += 1;
    utteranceRef.current = null;
    cancelActiveSpeech();
  }, []);

  const advanceToNextScene = useCallback(
    (fromIndex: number) => {
      clearProgressInterval();
      pausedRef.current = false;
      charOffsetRef.current = 0;
      boundaryPctRef.current = 0;
      boundaryFiredRef.current = false;
      speedAtPauseRef.current = null;

      if (fromIndex < scenesLengthRef.current - 1) {
        progressRef.current = 0;
        setCharOffset(0);
        setSelectedFile(null);
        setSceneProgress(0);
        setCurrentIndex(fromIndex + 1);
      } else {
        progressRef.current = 100;
        setCharOffset(0);
        setSceneProgress(100);
        isPlayingRef.current = false;
        setIsPlaying(false);
      }
    },
    [clearProgressInterval]
  );

  const startProgressInterval = useCallback(
    (
      scene: WalkthroughScene,
      sceneIndex: number,
      playbackSpeed: PlaybackSpeed,
      speechSynced: boolean
    ) => {
      clearProgressInterval();
      if (typeof window === "undefined") return;

      const narration = scene.narration;
      const estimatedSeconds = Math.max(
        scene.durationSeconds,
        narration.split(/\s+/).length / 2.2
      );
      const effectiveDurationSeconds = Math.max(
        1,
        estimatedSeconds / playbackSpeed
      );
      let lastTick = Date.now();

      intervalRef.current = window.setInterval(() => {
        if (!isPlayingRef.current) return;

        const now = Date.now();
        const dtSeconds = Math.max(0, (now - lastTick) / 1000);
        lastTick = now;
        const deltaPct = (dtSeconds / effectiveDurationSeconds) * 100;

        if (speechSynced) {
          if (boundaryFiredRef.current) {
            const maxAllowed = Math.min(96, boundaryPctRef.current + 8);
            const nextPct = Math.min(maxAllowed, progressRef.current + deltaPct);
            progressRef.current = nextPct;
            setSceneProgress(nextPct);
          } else {
            const timerProgress = Math.min(96, progressRef.current + deltaPct);
            progressRef.current = timerProgress;
            setSceneProgress(timerProgress);

            const nextCharOffset = Math.floor(
              (timerProgress / 100) * narration.length
            );
            if (nextCharOffset !== charOffsetRef.current) {
              charOffsetRef.current = nextCharOffset;
              setCharOffset(nextCharOffset);
            }
          }
        } else {
          const timerProgress = progressRef.current + deltaPct;
          if (timerProgress >= 100) {
            advanceToNextScene(sceneIndex);
          } else {
            progressRef.current = timerProgress;
            setSceneProgress(timerProgress);

            const nextCharOffset = Math.floor(
              (timerProgress / 100) * narration.length
            );
            if (nextCharOffset !== charOffsetRef.current) {
              charOffsetRef.current = nextCharOffset;
              setCharOffset(nextCharOffset);
            }
          }
        }
      }, 100);
    },
    [advanceToNextScene, clearProgressInterval]
  );

  const startPlaybackSegment = useCallback(
    (
      scene: WalkthroughScene,
      sceneIndex: number,
      baseOffset: number,
      initialProgress: number,
      useSpeech: boolean,
      playbackSpeed: PlaybackSpeed
    ) => {
      clearProgressInterval();
      stopSpeech();

      boundaryFiredRef.current = false;
      boundaryPctRef.current = initialProgress;
      progressRef.current = initialProgress;
      const narration = scene.narration;
      let safeBaseOffset = Math.max(0, Math.min(narration.length, baseOffset));
      while (
        safeBaseOffset > 0 &&
        safeBaseOffset < narration.length &&
        /\S/.test(narration[safeBaseOffset]) &&
        /\S/.test(narration[safeBaseOffset - 1])
      ) {
        safeBaseOffset -= 1;
      }
      const remainingText = narration.slice(safeBaseOffset);

      if (
        useSpeech &&
        remainingText.trim().length > 0 &&
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof SpeechSynthesisUtterance !== "undefined"
      ) {
        const runId = ++speechRunIdRef.current;
        const utterance = new SpeechSynthesisUtterance(remainingText);
        utterance.rate = playbackSpeed;
        utterance.pitch = 1;
        utteranceRef.current = utterance;
        let lastBoundaryChar = 0;

        utterance.onboundary = (event) => {
          if (speechRunIdRef.current !== runId) return;
          if (
            typeof event.charIndex !== "number" ||
            !Number.isFinite(event.charIndex) ||
            event.charIndex <= lastBoundaryChar
          ) {
            return;
          }
          lastBoundaryChar = event.charIndex;
          boundaryFiredRef.current = true;

          const absoluteChar = Math.min(
            narration.length,
            safeBaseOffset + event.charIndex
          );
          charOffsetRef.current = absoluteChar;
          setCharOffset(absoluteChar);

          const charPct =
            narration.length > 0
              ? Math.min(96, (absoluteChar / narration.length) * 100)
              : 0;
          boundaryPctRef.current = charPct;

          if (charPct > progressRef.current) {
            progressRef.current = charPct;
            setSceneProgress(charPct);
          }
        };

        utterance.onend = () => {
          if (speechRunIdRef.current !== runId) return;
          utteranceRef.current = null;
          if (!isPlayingRef.current) return;
          advanceToNextScene(sceneIndex);
        };

        utterance.onerror = (event) => {
          if (speechRunIdRef.current !== runId) return;
          if (event.error === "interrupted" || event.error === "canceled") {
            return;
          }
          utteranceRef.current = null;
          boundaryFiredRef.current = false;
          if (
            event.error === "not-allowed" ||
            event.error === "synthesis-unavailable"
          ) {
            setSpeechUnavailableForRun(true);
          }
          if (isPlayingRef.current) {
            startProgressInterval(scene, sceneIndex, playbackSpeed, false);
          }
        };

        window.speechSynthesis.speak(utterance);
        startProgressInterval(scene, sceneIndex, playbackSpeed, true);
      } else {
        startProgressInterval(scene, sceneIndex, playbackSpeed, false);
      }
    },
    [advanceToNextScene, clearProgressInterval, startProgressInterval, stopSpeech]
  );

  // Start scene playback from offset 0 whenever the active scene changes
  useEffect(() => {
    if (!activeScene) return;

    pausedRef.current = false;
    charOffsetRef.current = 0;
    progressRef.current = 0;
    boundaryPctRef.current = 0;
    boundaryFiredRef.current = false;
    speedAtPauseRef.current = null;

    if (isPlayingRef.current) {
      startPlaybackSegment(
        activeScene,
        safeIndex,
        0,
        0,
        canSpeakRef.current,
        speedRef.current
      );
    } else {
      clearProgressInterval();
      stopSpeech();
    }

    return () => {
      clearProgressInterval();
      stopSpeech();
    };
  }, [
    activeScene,
    clearProgressInterval,
    safeIndex,
    startPlaybackSegment,
    stopSpeech,
  ]);

  // Cancel speech and clear offsets unconditionally on unmount
  useEffect(() => {
    return () => {
      pausedRef.current = false;
      charOffsetRef.current = 0;
      progressRef.current = 0;
      boundaryPctRef.current = 0;
      boundaryFiredRef.current = false;
      speedAtPauseRef.current = null;
      clearProgressInterval();
      stopSpeech();
    };
  }, [clearProgressInterval, stopSpeech]);

  const handleTogglePlay = () => {
    if (!activeScene) return;

    if (isPlaying) {
      clearProgressInterval();
      pausedRef.current = true;
      speedAtPauseRef.current = speed;
      isPlayingRef.current = false;
      setIsPlaying(false);

      if (
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        window.speechSynthesis.speaking
      ) {
        window.speechSynthesis.pause();
      }
      return;
    }

    if (safeIndex === scenes.length - 1 && progressRef.current >= 100) {
      pausedRef.current = false;
      charOffsetRef.current = 0;
      progressRef.current = 0;
      boundaryPctRef.current = 0;
      boundaryFiredRef.current = false;
      speedAtPauseRef.current = null;
      setSpeechUnavailableForRun(false);
      setCharOffset(0);
      setSelectedFile(null);
      setSceneProgress(0);
      isPlayingRef.current = true;
      setIsPlaying(true);

      if (safeIndex !== 0) {
        setCurrentIndex(0);
      } else {
        const nextCanSpeak = speechSupported && !isMuted;
        canSpeakRef.current = nextCanSpeak;
        startPlaybackSegment(activeScene, 0, 0, 0, nextCanSpeak, speed);
      }
      return;
    }

    const wasPaused = pausedRef.current;
    const speedUnchanged = speedAtPauseRef.current === speed;
    pausedRef.current = false;
    speedAtPauseRef.current = null;
    setSpeechUnavailableForRun(false);
    isPlayingRef.current = true;
    setIsPlaying(true);

    const nextCanSpeak = speechSupported && !isMuted;
    canSpeakRef.current = nextCanSpeak;

    if (nextCanSpeak) {
      if (
        wasPaused &&
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        window.speechSynthesis.paused &&
        utteranceRef.current &&
        speedUnchanged
      ) {
        window.speechSynthesis.resume();
        startProgressInterval(activeScene, safeIndex, speed, true);
      } else {
        startPlaybackSegment(
          activeScene,
          safeIndex,
          charOffsetRef.current,
          progressRef.current,
          true,
          speed
        );
      }
    } else {
      startProgressInterval(activeScene, safeIndex, speed, false);
    }
  };

  const handleSelectScene = (index: number) => {
    if (index < 0 || index >= scenes.length) return;
    clearProgressInterval();
    stopSpeech();
    pausedRef.current = false;
    charOffsetRef.current = 0;
    progressRef.current = 0;
    boundaryPctRef.current = 0;
    boundaryFiredRef.current = false;
    speedAtPauseRef.current = null;
    setCharOffset(0);
    setSelectedFile(null);
    setSceneProgress(0);

    if (index !== safeIndex) {
      setCurrentIndex(index);
    } else if (isPlaying && scenes[index]) {
      startPlaybackSegment(scenes[index], index, 0, 0, canSpeak, speed);
    }
  };

  const handleToggleMute = () => {
    if (!isMuted) {
      stopSpeech();
      boundaryFiredRef.current = false;
      canSpeakRef.current = false;
      setIsMuted(true);
      if (isPlaying && activeScene) {
        startProgressInterval(activeScene, safeIndex, speed, false);
      }
    } else {
      setSpeechUnavailableForRun(false);
      setIsMuted(false);
      const nextCanSpeak = speechSupported;
      canSpeakRef.current = nextCanSpeak;
      if (isPlaying && activeScene && nextCanSpeak) {
        startPlaybackSegment(
          activeScene,
          safeIndex,
          charOffsetRef.current,
          progressRef.current,
          true,
          speed
        );
      }
    }
  };

  const handleCycleSpeed = () => {
    const nextIdx = (SPEED_OPTIONS.indexOf(speed) + 1) % SPEED_OPTIONS.length;
    const nextSpeed = SPEED_OPTIONS[nextIdx];
    speedRef.current = nextSpeed;
    setSpeed(nextSpeed);

    if (isPlaying && activeScene) {
      if (canSpeak) {
        startPlaybackSegment(
          activeScene,
          safeIndex,
          charOffsetRef.current,
          progressRef.current,
          true,
          nextSpeed
        );
      } else {
        startProgressInterval(activeScene, safeIndex, nextSpeed, false);
      }
    }
  };

  const handleToggleFileChip = (filePath: string) => {
    setSelectedFile((prev) => (prev === filePath ? null : filePath));
  };

  const voiceStatusLabel = !speechSupported
    ? "TIMER MODE"
    : isMuted
    ? "MUTED"
    : speechUnavailableForRun
    ? "FALLBACK TIMER"
    : isPlaying
    ? "VOICE ACTIVE"
    : "VOICE READY";

  if (!activeScene) {
    return null;
  }

  const sceneKind = resolveSceneKind(activeScene);
  const totalDurationSeconds = scenes.reduce(
    (sum, scene) => sum + scene.durationSeconds,
    0
  );
  const durationBadgeLabel =
    scenes.length === 5
      ? "~45s • 5 Scenes"
      : `~${totalDurationSeconds}s • ${scenes.length} Scenes`;
  const activeSubtitleChar = charOffset;

  return (
    <div className="w-full">
      <div className="relative flex min-h-[520px] w-full flex-col justify-between overflow-hidden rounded-lg border border-[#27272A] bg-[#09090B] text-[#FAFAFA] md:aspect-video md:min-h-[480px]">
        {/* Subtle 1px Architectural Grid Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #FAFAFA 1px, transparent 1px), linear-gradient(to bottom, #FAFAFA 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />

        {/* Top Cinema Telemetry Header */}
        <div className="relative z-10 flex h-11 items-center justify-between gap-3 border-b border-[#27272A] bg-[#0C0C0E] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate font-mono text-xs font-medium text-[#FAFAFA]">
              {report.owner}/{report.repoName}
            </span>
            <span className="shrink-0 rounded border border-[#27272A] bg-[#121215] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#A1A1AA]">
              SCENE {String(safeIndex + 1).padStart(2, "0")} /{" "}
              {String(scenes.length).padStart(2, "0")}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tracking-wider text-[#A1A1AA]">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isPlaying && canSpeak
                  ? "bg-[#10B981]"
                  : isMuted
                  ? "bg-[#71717A]"
                  : isPlaying
                  ? "bg-[#FAFAFA]"
                  : "bg-[#52525B]"
              )}
            />
            <span>{voiceStatusLabel}</span>
          </div>
        </div>

        {/* Animated Visual Stage */}
        <div className="relative z-10 flex min-h-[250px] flex-1 flex-col justify-center px-4 py-4 sm:px-8 sm:py-5">
          {!isPlaying && sceneProgress === 0 && safeIndex === 0 ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#09090B]/55 p-4 backdrop-blur-[2px]">
              <div className="flex max-w-md flex-col items-center gap-3.5 rounded-lg border border-[#27272A] bg-[#09090B]/85 px-6 py-5 text-center shadow-2xl">
                <span className="inline-flex items-center rounded-full border border-[#27272A] bg-[#121215] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#A1A1AA]">
                  {durationBadgeLabel}
                </span>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-[#09090B] shadow-sm transition-colors hover:bg-[#E4E4E7] focus:outline-none focus:ring-2 focus:ring-white/40"
                >
                  <span aria-hidden="true">▶</span>
                  <span>Play Repository Walkthrough</span>
                </button>

                <p className="text-xs text-[#A1A1AA]">
                  Visual &amp; narrated tour of how this codebase works
                </p>
              </div>
            </div>
          ) : null}

          <AnimatePresence mode="wait">
          <motion.div
            key={`${activeScene.sceneNumber}-${activeScene.badge}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
            className="mx-auto flex w-full max-w-4xl flex-col gap-3.5"
          >
            {/* Scene Eyebrow Strip */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={cn(
                  "inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider",
                  sceneKind === "risk"
                    ? "border-[#EF4444]/40 bg-[#121215] text-[#EF4444]"
                    : sceneKind === "hardening"
                    ? "border-[#10B981]/40 bg-[#121215] text-[#10B981]"
                    : "border-[#27272A] bg-[#121215] text-[#A1A1AA]"
                )}
              >
                {activeScene.badge}
              </span>
              <span className="font-mono text-xs text-[#71717A]">
                {String(safeIndex + 1).padStart(2, "0")} — {activeScene.title}
              </span>
            </div>

            {/* Scene-Specific Bespoke Layout */}
            {sceneKind === "overview" ? (
              <SceneOverviewStage
                scene={activeScene}
                report={report}
                sceneProgress={sceneProgress}
                isPlaying={isPlaying}
                speed={speed}
                selectedFile={selectedFile}
                onSelectFile={handleToggleFileChip}
              />
            ) : sceneKind === "architecture" ? (
              <SceneArchitectureStage
                scene={activeScene}
                report={report}
                sceneProgress={sceneProgress}
                isPlaying={isPlaying}
                speed={speed}
                selectedFile={selectedFile}
                onSelectFile={handleToggleFileChip}
              />
            ) : sceneKind === "dataflow" ? (
              <SceneDataFlowStage
                scene={activeScene}
                report={report}
                sceneProgress={sceneProgress}
                isPlaying={isPlaying}
                speed={speed}
                selectedFile={selectedFile}
                onSelectFile={handleToggleFileChip}
              />
            ) : sceneKind === "risk" ? (
              <SceneRiskStage
                scene={activeScene}
                report={report}
                sceneProgress={sceneProgress}
                isPlaying={isPlaying}
                speed={speed}
                selectedFile={selectedFile}
                onSelectFile={handleToggleFileChip}
              />
            ) : (
              <SceneHardeningStage
                scene={activeScene}
                report={report}
                sceneProgress={sceneProgress}
                isPlaying={isPlaying}
                speed={speed}
                selectedFile={selectedFile}
                onSelectFile={handleToggleFileChip}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Subtitle Strip + Player Controls */}
      <div className="relative z-10 border-t border-[#27272A] bg-[#0C0C0E]/95">
        <KineticSubtitleBar
          sceneNumber={activeScene.sceneNumber}
          narration={activeScene.narration}
          activeCharIndex={activeSubtitleChar}
          isPlaying={isPlaying}
          isFinished={isFinished}
        />

        {/* Timeline & Player Controls */}
        <div className="flex flex-col gap-3 px-4 py-3 sm:px-6">
          {/* Clickable Segmented Timeline Progress Bar */}
          <div
            role="group"
            aria-label="Scene timeline"
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${scenes.length}, minmax(0, 1fr))`,
            }}
          >
            {scenes.map((scene, idx) => {
              const fillPercent =
                idx < safeIndex ? 100 : idx === safeIndex ? sceneProgress : 0;
              return (
                <button
                  key={`progress-${scene.sceneNumber}-${idx}`}
                  type="button"
                  onClick={() => handleSelectScene(idx)}
                  aria-label={`Jump to scene ${idx + 1}: ${scene.title}`}
                  title={`Scene ${idx + 1}: ${scene.title}`}
                  className="group relative h-1.5 w-full overflow-hidden rounded-sm bg-[#27272A] transition-colors hover:bg-[#3F3F46]"
                >
                  <div
                    className={cn(
                      "h-full rounded-sm transition-[width] duration-75",
                      idx <= safeIndex ? "bg-[#FAFAFA]" : "bg-transparent"
                    )}
                    style={{ width: `${Math.max(0, Math.min(100, fillPercent))}%` }}
                  />
                </button>
              );
            })}
          </div>

          {/* Interactive Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Play/Pause & Chapter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3F3F46] bg-[#121215] px-3 py-1.5 font-mono text-xs font-medium text-[#FAFAFA] transition-colors duration-[180ms] hover:border-[#52525B] hover:bg-[#18181B]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                ) : isFinished ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Replay</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-1">
                {scenes.map((scene, idx) => {
                  const isCurrent = idx === safeIndex;
                  return (
                    <button
                      key={`chapter-${scene.sceneNumber}-${idx}`}
                      type="button"
                      onClick={() => handleSelectScene(idx)}
                      title={`${scene.badge}: ${scene.title}`}
                      className={cn(
                        "rounded-md border px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors duration-[180ms]",
                        isCurrent
                          ? "border-[#FAFAFA]/40 bg-[#18181B] text-[#FAFAFA]"
                          : "border-[#27272A] bg-[#09090B] text-[#71717A] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                      )}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Voice Toggle & Speed Cycle */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                disabled={!speechSupported}
                title={
                  speechSupported
                    ? isMuted
                      ? "Unmute voice narration"
                      : "Mute voice narration"
                    : "Web Speech synthesis unavailable in this browser"
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-xs font-medium transition-colors duration-[180ms]",
                  !speechSupported
                    ? "cursor-not-allowed border-[#27272A] bg-[#09090B] text-[#52525B]"
                    : isMuted
                    ? "border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                    : "border-[#10B981]/35 bg-[#121215] text-[#10B981] hover:border-[#10B981]/55"
                )}
              >
                {isMuted || !speechSupported ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                <span>{isMuted || !speechSupported ? "Muted" : "Voice On"}</span>
              </button>

              <button
                type="button"
                onClick={handleCycleSpeed}
                title="Cycle playback speed"
                className="inline-flex items-center gap-1 rounded-md border border-[#27272A] bg-[#121215] px-2.5 py-1.5 font-mono text-xs font-medium tabular-nums text-[#FAFAFA] transition-colors duration-[180ms] hover:border-[#3F3F46] hover:bg-[#18181B]"
              >
                <Gauge className="h-3.5 w-3.5 text-[#A1A1AA]" />
                <span>{speed}x</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>

      <RepoPlainEnglishGuide report={report} scenes={scenes} />
    </div>
  );
}

const GUIDE_LAYER_ORDER: ArchLayer[] = [
  "FRONTEND",
  "API",
  "AI_SERVICE",
  "DATABASE",
  "EXTERNAL",
];

const GUIDE_LAYER_META: Record<
  ArchLayer,
  { role: string; badgeClass: string; accentClass: string }
> = {
  FRONTEND: {
    role: "Entry UI & Client",
    badgeClass: "border-[#C7D2FE] bg-[#EEF2FF] text-[#4338CA]",
    accentClass: "border-t-2 border-t-[#4F46E5]",
  },
  API: {
    role: "Routes & Middleware",
    badgeClass: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]",
    accentClass: "border-t-2 border-t-[#0284C7]",
  },
  AI_SERVICE: {
    role: "AI Models & Agents",
    badgeClass: "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]",
    accentClass: "border-t-2 border-t-[#7C3AED]",
  },
  DATABASE: {
    role: "Data & Persistence",
    badgeClass: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]",
    accentClass: "border-t-2 border-t-[#059669]",
  },
  EXTERNAL: {
    role: "External Services",
    badgeClass: "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]",
    accentClass: "border-t-2 border-t-[#64748B]",
  },
};

interface KeyFileResponsibility {
  filePath: string;
  layer?: ArchLayer;
  role: string;
}

function buildKeyFileResponsibilities(
  report: AuditReport,
  scenes: WalkthroughScene[]
): KeyFileResponsibility[] {
  const orderedPaths: string[] = [];
  const seen = new Set<string>();

  const registerPath = (rawPath: string) => {
    const trimmed = rawPath.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    orderedPaths.push(trimmed);
  };

  for (const node of report.nodes) {
    registerPath(node.filePath);
  }
  for (const scene of scenes) {
    for (const filePath of scene.highlightedFiles) {
      registerPath(filePath);
    }
  }

  return orderedPaths.map((filePath) => {
    const matchingNodes = report.nodes.filter(
      (node) => node.filePath.trim() === filePath
    );
    const matchingVulns = report.vulnerabilities.filter(
      (vuln) => vuln.filePath.trim() === filePath
    );
    const matchingScenes = scenes.filter((scene) =>
      scene.highlightedFiles.some((f) => f.trim() === filePath)
    );

    let role: string;
    if (matchingNodes.length > 0) {
      role = Array.from(
        new Set(
          matchingNodes.map((node) => `${node.label} — ${node.summary}`)
        )
      ).join(" ");
    } else if (matchingVulns.length > 0) {
      const topFinding = matchingVulns[0];
      role = `${topFinding.title} — ${topFinding.description}`;
    } else if (matchingScenes.length > 0) {
      const firstScene = matchingScenes[0];
      const idx = firstScene.highlightedFiles.findIndex(
        (f) => f.trim() === filePath
      );
      const pairedPoint = idx >= 0 ? firstScene.visualPoints[idx] : undefined;
      role =
        pairedPoint ??
        `${firstScene.title} (${firstScene.badge}) — ${firstScene.visualHeadline}`;
    } else {
      role = "Core source file referenced in the repository architecture.";
    }

    return {
      filePath,
      layer: matchingNodes[0]?.layer,
      role,
    };
  });
}

function RepoComponentFlowDiagram({
  nodes,
  edges,
}: {
  nodes: ArchNodeData[];
  edges: ArchEdgeData[];
}) {
  const nodeById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes]
  );

  const outgoingByNodeId = useMemo(() => {
    const map = new Map<string, ArchEdgeData[]>();
    for (const edge of edges) {
      const existing = map.get(edge.source) ?? [];
      existing.push(edge);
      map.set(edge.source, existing);
    }
    return map;
  }, [edges]);

  const activeLayers = useMemo(() => {
    const grouped = new Map<ArchLayer, ArchNodeData[]>();
    for (const layer of GUIDE_LAYER_ORDER) {
      grouped.set(layer, []);
    }
    for (const node of nodes) {
      grouped.get(node.layer)?.push(node);
    }
    return GUIDE_LAYER_ORDER.map((layer) => ({
      layer,
      items: grouped.get(layer) ?? [],
    })).filter((entry) => entry.items.length > 0);
  }, [nodes]);

  if (nodes.length === 0) {
    return (
      <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-[#64748B]">
        No architectural nodes were mapped for this repository.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Horizontal / Stacked Tiered Architecture Flow */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-stretch lg:gap-2">
        {activeLayers.map((group, idx) => {
          const meta = GUIDE_LAYER_META[group.layer];
          return (
            <div
              key={group.layer}
              className="flex min-w-0 flex-1 flex-col gap-2.5 lg:flex-row lg:items-stretch lg:gap-2"
            >
              <div
                className={cn(
                  "flex min-w-0 flex-1 flex-col gap-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3",
                  meta.accentClass
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                      meta.badgeClass
                    )}
                  >
                    {group.layer}
                  </span>
                  <span className="truncate font-mono text-[10px] text-[#64748B]">
                    {meta.role}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {group.items.map((node) => {
                    const outgoing = outgoingByNodeId.get(node.id) ?? [];
                    return (
                      <div
                        key={node.id}
                        className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2 shadow-2xs"
                      >
                        <div className="truncate text-xs font-semibold text-[#0F172A]">
                          {node.label}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[#64748B]">
                          {node.filePath}
                        </div>
                        {outgoing.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1 border-t border-[#F1F5F9] pt-1.5">
                            {outgoing.slice(0, 2).map((edge) => {
                              const targetNode = nodeById.get(edge.target);
                              return (
                                <span
                                  key={edge.id}
                                  className="inline-flex max-w-full items-center gap-1 truncate rounded bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10px] text-[#475569]"
                                >
                                  <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[#64748B]" />
                                  <span className="truncate">
                                    {targetNode?.label ?? edge.target}
                                  </span>
                                </span>
                              );
                            })}
                            {outgoing.length > 2 ? (
                              <span className="font-mono text-[10px] text-[#64748B]">
                                +{outgoing.length - 2} more
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {idx < activeLayers.length - 1 ? (
                <div
                  aria-hidden="true"
                  className="flex shrink-0 items-center justify-center text-[#94A3B8]"
                >
                  <ArrowDown className="h-4 w-4 lg:hidden" />
                  <ArrowRight className="hidden h-4 w-4 lg:block" />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Explicit Directed Data-Flow Connections from report.edges */}
      {edges.length > 0 ? (
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Directed Data Flow Edges
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
              {edges.length} {edges.length === 1 ? "connection" : "connections"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {edges.map((edge) => {
              const sourceNode = nodeById.get(edge.source);
              const targetNode = nodeById.get(edge.target);
              return (
                <div
                  key={edge.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[#0F172A]">
                      {sourceNode?.label ?? edge.source}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
                    <span className="font-medium text-[#0F172A]">
                      {targetNode?.label ?? edge.target}
                    </span>
                  </div>
                  <span className="shrink-0 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10px] text-[#475569]">
                    {edge.protocol ? `${edge.protocol} · ` : ""}
                    {edge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RepoPlainEnglishGuide({
  report,
  scenes,
}: {
  report: AuditReport;
  scenes: WalkthroughScene[];
}) {
  const scene1 = scenes.find((scene) => scene.sceneNumber === 1) ?? scenes[0];
  const scene3 =
    scenes.find((scene) => scene.sceneNumber === 3) ??
    scenes.find((scene) => scene.badge.toUpperCase().trim() === "DATA FLOW") ??
    scenes[2];

  const keyFiles = useMemo(
    () => buildKeyFileResponsibilities(report, scenes),
    [report, scenes]
  );

  return (
    <section
      aria-labelledby="repo-guide-heading"
      className="mt-6 rounded-lg border border-[#E2E8F0] bg-white p-6 text-[#0F172A] shadow-xs"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#4338CA]">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <h2
              id="repo-guide-heading"
              className="text-base font-semibold tracking-tight text-[#0F172A]"
            >
              Repository Architecture &amp; Plain-English Guide
            </h2>
            <p className="font-mono text-xs text-[#64748B]">
              {report.owner}/{report.repoName} • {report.nodes.length} mapped
              components • {keyFiles.length} key files
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 space-y-8">
        {/* 1. What This Repository Does */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            What This Repository Does
          </h3>
          <p className="text-sm leading-relaxed text-[#334155]">
            {report.summary}
          </p>

          {(scene1 || scene3) ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {scene1 ? (
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4338CA]">
                      Scene 01 · {scene1.badge}
                    </span>
                    <span className="text-xs font-medium text-[#0F172A]">
                      {scene1.title}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#0F172A]">
                    {scene1.visualHeadline}
                  </p>
                  {scene1.narration.trim() !== report.summary.trim() ? (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                      {scene1.narration}
                    </p>
                  ) : null}
                  {scene1.visualPoints.length > 0 ? (
                    <ul className="mt-3 space-y-1.5">
                      {scene1.visualPoints.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[#334155]"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#4F46E5]" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              {scene3 ? (
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0369A1]">
                      Scene {String(scene3.sceneNumber).padStart(2, "0")} ·{" "}
                      {scene3.badge}
                    </span>
                    <span className="text-xs font-medium text-[#0F172A]">
                      {scene3.title}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#0F172A]">
                    {scene3.visualHeadline}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                    {scene3.narration}
                  </p>
                  {scene3.visualPoints.length > 0 ? (
                    <ul className="mt-3 space-y-1.5">
                      {scene3.visualPoints.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[#334155]"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7]" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* 2. Visual Component Flow Diagram */}
        <div className="space-y-3 border-t border-[#E2E8F0] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#64748B]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Visual Component Flow Diagram
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[#64748B]">
              Entry (FRONTEND / API) → Services (AI_SERVICE / DATABASE / EXTERNAL)
            </span>
          </div>

          <RepoComponentFlowDiagram nodes={report.nodes} edges={report.edges} />
        </div>

        {/* 3. Key Files & Responsibilities Table */}
        <div className="space-y-3 border-t border-[#E2E8F0] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-[#64748B]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Key Files &amp; Responsibilities
              </h3>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
              {keyFiles.length} unique {keyFiles.length === 1 ? "file" : "files"}
            </span>
          </div>

          {keyFiles.length > 0 ? (
            <div className="overflow-x-auto rounded-md border border-[#E2E8F0]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-mono text-[11px] uppercase tracking-wider text-[#64748B]">
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      File Path
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Plain-English Role
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {keyFiles.map((item) => (
                    <tr
                      key={item.filePath}
                      className="transition-colors hover:bg-[#F8FAFC]"
                    >
                      <td className="px-4 py-3 align-top font-mono text-xs font-medium text-[#0F172A]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-all">{item.filePath}</span>
                          {item.layer ? (
                            <span
                              className={cn(
                                "rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                GUIDE_LAYER_META[item.layer].badgeClass
                              )}
                            >
                              {item.layer}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-xs leading-relaxed text-[#475569]">
                        {item.role}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-4 text-xs text-[#64748B]">
              No highlighted files were included in this report.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
