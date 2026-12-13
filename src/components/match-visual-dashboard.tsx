"use client";

import type React from "react";
import { Database, RefreshCw } from "lucide-react";
import { clampMetric } from "@/src/lib/workspace-analysis";
import type { PlayerEventDataResponse, ProbabilitySummary, TeamProfile } from "@/src/lib/workspace-ui-types";

export function MetricBar({ label, value, tone = "green" }: { label: string; value: number; tone?: "green" | "blue" | "amber" }) {
  return (
    <div className="metric-bar">
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className={`metric-track ${tone}`}>
        <i style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function ComparisonRow({
  label,
  left,
  right
}: {
  label: string;
  left: number;
  right: number;
}) {
  const total = Math.max(left + right, 1);
  const leftWidth = Math.max(6, (left / total) * 100);
  const rightWidth = Math.max(6, (right / total) * 100);

  return (
    <div className="comparison-row">
      <div className="comparison-head">
        <strong>{left}</strong>
        <span>{label}</span>
        <strong>{right}</strong>
      </div>
      <div className="comparison-track">
        <i className="left" style={{ width: `${leftWidth}%` }} />
        <i className="right" style={{ width: `${rightWidth}%` }} />
      </div>
    </div>
  );
}

export function MatchVisualDashboard({
  teamA,
  teamB,
  probability,
  eventData,
  eventLoading,
  onImportEvents,
  allowMockData = false,
  renderTeamBadge
}: {
  teamA: TeamProfile;
  teamB: TeamProfile;
  probability: ProbabilitySummary;
  eventData: PlayerEventDataResponse | null;
  eventLoading: boolean;
  onImportEvents: () => void;
  allowMockData?: boolean;
  renderTeamBadge: (team: TeamProfile) => React.ReactNode;
}) {
  const predictionReady = probability.teamA + probability.draw + probability.teamB > 0;
  const drawEnd = probability.teamA + probability.draw;
  const eventSummary = eventData?.summary;
  const metricsAvailable = teamA.metricsStatus === "verified" && teamB.metricsStatus === "verified"
    || allowMockData && teamA.metricsStatus === "mock" && teamB.metricsStatus === "mock";
  const teamAThreat = metricsAvailable ? clampMetric(teamA.attack * 0.42 + teamA.press * 0.25 + teamA.xgFor * 12, 18, 88) : 0;
  const teamBThreat = metricsAvailable ? clampMetric(teamB.attack * 0.42 + teamB.press * 0.25 + teamB.xgFor * 12, 18, 88) : 0;
  const teamABalance = metricsAvailable ? clampMetric((teamA.attack + teamA.defense + teamA.form) / 3) : 0;
  const teamBBalance = metricsAvailable ? clampMetric((teamB.attack + teamB.defense + teamB.form) / 3) : 0;

  return (
    <div className="visual-dashboard">
      <div className="visual-card probability-visual">
        <div
          className="probability-donut"
          style={{
            background: predictionReady
              ? `conic-gradient(var(--green) 0 ${probability.teamA}%, var(--amber) ${probability.teamA}% ${drawEnd}%, var(--blue) ${drawEnd}% 100%)`
              : "var(--surface-soft)"
          }}
        >
          <div>
            <strong>{predictionReady ? `${probability.teamA}%` : "--"}</strong>
            <span>{teamA.name}</span>
          </div>
        </div>
        <div className="visual-legend">
          <span>
            <i className="green" />
            {teamA.name} {predictionReady ? `${probability.teamA}%` : "--"}
          </span>
          <span>
            <i className="amber" />
            平局 {predictionReady ? `${probability.draw}%` : "--"}
          </span>
          <span>
            <i className="blue" />
            {teamB.name} {predictionReady ? `${probability.teamB}%` : "--"}
          </span>
        </div>
      </div>

      <div className="visual-card pitch-visual-card">
        <div className="pitch-visual">
          <div className="pitch-half left" style={{ width: `${teamAThreat}%` }} />
          <div className="pitch-half right" style={{ width: `${teamBThreat}%` }} />
          <div className="pitch-axis" />
          <div className="pitch-team-chip left">
            {renderTeamBadge(teamA)}
            <span>{metricsAvailable ? teamA.attack : "--"}</span>
          </div>
          <div className="pitch-team-chip right">
            <span>{metricsAvailable ? teamB.attack : "--"}</span>
            {renderTeamBadge(teamB)}
          </div>
          <b>{probability.score}</b>
        </div>
        <div className="pitch-data-row">
          <span>进攻势能 {metricsAvailable ? `${teamA.attack} / ${teamB.attack}` : "待核验"}</span>
          <span>压迫 {metricsAvailable ? `${teamA.press} / ${teamB.press}` : "待核验"}</span>
          <span>xG {metricsAvailable ? `${teamA.xgFor.toFixed(2)} / ${teamB.xgFor.toFixed(2)}` : "待核验"}</span>
        </div>
      </div>

      <div className="visual-card data-visual-card">
        <div className="data-visual-head">
          <div>
            <span>事件数据</span>
            <strong>{eventSummary ? `${eventSummary.totalEvents} 条` : "待获取"}</strong>
          </div>
          <button type="button" onClick={onImportEvents} disabled={eventLoading}>
            {eventLoading ? <RefreshCw className="spin" size={14} aria-hidden="true" /> : <Database size={14} aria-hidden="true" />}
            {eventLoading ? "获取中" : "获取"}
          </button>
        </div>
        <div className="data-visual-bars">
          <div>
            <span>综合均衡</span>
            <b>{metricsAvailable ? teamABalance : "--"}</b>
            <i style={{ width: `${teamABalance}%` }} />
          </div>
          <div>
            <span>对手均衡</span>
            <b>{metricsAvailable ? teamBBalance : "--"}</b>
            <i className="blue" style={{ width: `${teamBBalance}%` }} />
          </div>
          <div>
            <span>{eventSummary ? "射门 / 防守事件" : "事件样本"}</span>
            <b>
              {eventSummary
                ? `${eventSummary.shots} / ${eventSummary.tackles + eventSummary.blocks + eventSummary.interceptions}`
                : "未载入"}
            </b>
            <i className="amber" style={{ width: `${eventSummary ? 82 : 22}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

