"use client";

import { useEffect, useState } from "react";
import type { MatchNewsItem } from "@/src/lib/free-match-news";

type Props = {
  teamA: string;
  teamB: string;
};

type NewsState = {
  key: string;
  items: MatchNewsItem[];
  sources: string[];
};

function formatNewsAge(iso: string) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const hours = Math.max(1, Math.round((Date.now() - ms) / 3_600_000));
  if (hours < 24) return `${hours} 小时前`;
  return `${Math.round(hours / 24)} 天前`;
}

export function PreMatchNewsPanel({ teamA, teamB }: Props) {
  const a = teamA.trim();
  const b = teamB.trim();
  const activeKey = a.length >= 2 && b.length >= 2 ? `${a}::${b}` : "";
  const [state, setState] = useState<NewsState>({ key: "", items: [], sources: [] });

  useEffect(() => {
    if (!activeKey) return;
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch(
          `/api/match-news?teamA=${encodeURIComponent(a)}&teamB=${encodeURIComponent(b)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setState({ key: activeKey, items: [], sources: [] });
          return;
        }
        const payload = await res.json();
        if (controller.signal.aborted) return;
        setState({
          key: activeKey,
          items: Array.isArray(payload?.items) ? payload.items : [],
          sources: Array.isArray(payload?.sources) ? payload.sources : []
        });
      } catch {
        if (!controller.signal.aborted) {
          setState({ key: activeKey, items: [], sources: [] });
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [activeKey, a, b]);

  if (!activeKey) return null;
  const loading = state.key !== activeKey;
  const items = state.key === activeKey ? state.items : [];
  const sources = state.key === activeKey ? state.sources : [];

  if (!loading && items.length === 0) return null;

  return (
    <section className="prematch-news-panel" aria-label="赛前实时伤停与资讯">
      <header className="prematch-news-head">
        <div>
          <span>PRE-MATCH INTEL · RSS</span>
          <strong>赛前实时伤停与动态（近 7 天免费资讯）</strong>
        </div>
        {sources.length > 0 ? <small>{sources.join(" / ")}</small> : null}
      </header>

      {loading ? (
        <p className="prematch-news-empty">正在拉取 BBC / Guardian / ESPN 最新赛前动态...</p>
      ) : (
        <ul className="prematch-news-list">
          {items.map((item) => (
            <li key={item.id}>
              <a href={item.link} target="_blank" rel="noopener noreferrer">
                <div className="prematch-news-meta">
                  <span className={`prematch-news-tag ${item.topic}`}>{item.topicLabel}</span>
                  <span>{item.source}</span>
                  <span>{formatNewsAge(item.publishedAt)}</span>
                </div>
                <strong>{item.title}</strong>
                {item.summary ? <p>{item.summary}</p> : null}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
