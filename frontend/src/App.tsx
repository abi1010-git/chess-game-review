import { useEffect, useState } from "react";
import { api2 } from "./api";
import { DashboardView } from "./DashboardView";
import { HistoryView } from "./HistoryView";
import { ImportView } from "./ImportView";
import { QueueView } from "./QueueView";
import { ReportView } from "./ReportView";
import { StudyView } from "./StudyView";
import { SpaceBar } from "./SpaceBar";
import { SuggestView } from "./SuggestView";
import { coach } from "./api";

export type Tab = "home" | "history" | "import" | "suggest" | "queue";
const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "Progress" },
  { id: "import", label: "Import games" },
  { id: "history", label: "Pick games" },
  { id: "queue", label: "Analysis" },
  { id: "suggest", label: "Compare periods" },
];

/** The tab named in the address bar (#import, #history, ...), if any. */
function tabFromHash(): Tab | null {
  const h = window.location.hash.replace("#", "");
  return TABS.some((t) => t.id === h) ? (h as Tab) : null;
}

export function App() {
  // null until we know where to start: a new visitor with no games lands on Import.
  const [tab, setTab] = useState<Tab | null>(tabFromHash);
  useEffect(() => {
    if (tab) return;
    api2.dashboard()
      .then((d) => setTab(d.coverage.games === 0 ? "import" : d.coverage.analyzed === 0 ? "history" : "home"))
      .catch(() => setTab("import"));
  }, []);
  useEffect(() => {
    if (tab && window.location.hash !== `#${tab}`) history.replaceState(null, "", `#${tab}`);
  }, [tab]);
  useEffect(() => {
    const onHash = () => { const t = tabFromHash(); if (t) { setReport(null); setStudy(null); setTab(t); } };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // The free host sleeps when idle; tell a visitor why the first load is slow instead of showing nothing.
  const [waking, setWaking] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaking(true), 3500);
    fetch("/api/health").catch(() => undefined).finally(() => { clearTimeout(timer); setWaking(false); });
    return () => clearTimeout(timer);
  }, []);
  const [report, setReport] = useState<{ gameId: number; ply?: number; from: Tab } | null>(null);
  const [study, setStudy] = useState<number | null>(null);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [gamesVersion, setGamesVersion] = useState(0);
  const [queueVersion, setQueueVersion] = useState(0);
  const bumpGames = () => setGamesVersion((v) => v + 1);
  const bumpQueue = () => setQueueVersion((v) => v + 1);
  const open = (gameId: number, ply?: number) => {
    setStudy(null);
    setReport({ gameId, ply, from: tab ?? "home" });
    window.scrollTo(0, 0);
  };
  const go = (t: Tab) => {
    setReport(null);
    setStudy(null);
    setTab(t);
  };
  const resume = (id: number) => {
    setReport(null);
    setStudy(id);
    window.scrollTo(0, 0);
  };
  const startStudy = (gameId: number, theme: string | null) => {
    setStudyError(null);
    coach.createStudy(gameId, theme).then((s) => resume(s.id)).catch((e) => setStudyError(e.message));
  };

  return (
    <>
      <header className="top">
        <button type="button" className="brand" onClick={() => go("home")}>
          <span className="logo" aria-hidden>♞</span>
          <span>Chess Game Review</span>
        </button>
      </header>
      <main>
        {!report && study === null && (tab === "import" || tab === "home" || tab === null) && (
          <section className="product-hero" aria-labelledby="product-title">
            <div>
              <div className="eyebrow">Your games, reviewed together</div>
              <h1 id="product-title">Find the mistakes<br />you keep making.</h1>
              <p>Turn your Lichess, Chess.com, or PGN games into a clear plan for what to practice next.</p>
            </div>
            <button className="primary" onClick={() => { go("import"); requestAnimationFrame(() => document.getElementById("import-workspace")?.focus()); }}>Import my games</button>
          </section>
        )}
        <section className="workspace" aria-label="Chess review workspace">
          <nav className="workspace-nav" aria-label="Chess review">
            {TABS.map((t) => (
              <button key={t.id} aria-current={!report && study === null && tab === t.id ? "page" : undefined} className={!report && !study && tab === t.id ? "on" : ""} onClick={() => go(t.id)}>{t.label}</button>
            ))}
          </nav>
          {waking && (
            <p className="notice notice-info waking">
              <span className="spinner" style={{ display: "inline-block" }} /> Waking up the server. It sleeps when nobody is using it, so the first visit can take up to a minute.
            </p>
          )}
          <SpaceBar version={gamesVersion} onChanged={() => { setReport(null); setStudy(null); setTab(tabFromHash() ?? "home"); bumpGames(); bumpQueue(); }} />
          <div className="workspace-content">
            {/* Keep the import view mounted so its progress polling continues on other tabs. */}
            {studyError && <p className="notice notice-error">{studyError}</p>}
            <div id="import-workspace" tabIndex={-1} hidden={report !== null || study !== null || tab !== "import"}><ImportView onImported={bumpGames} onNext={() => go("history")} /></div>
            {tab === null && !report ? <p className="muted">Loading…</p> : study !== null ? (
              <StudyView studyId={study} onBack={() => go(tab ?? "home")} onOpenReport={(id) => open(id)} />
            ) : report ? (
              <ReportView gameId={report.gameId} initialPly={report.ply} onOpen={open} onBack={() => go(report.from)} onStudy={startStudy} />
            ) : (
              <>
                {tab === "home" && <DashboardView refreshKey={gamesVersion + queueVersion} onOpen={open} onGo={go} onStudy={startStudy} onResume={resume} />}
                {tab === "history" && <HistoryView refreshKey={gamesVersion + queueVersion} onQueued={() => { bumpQueue(); go("queue"); }} onOpen={open} onGo={go} />}
                {tab === "suggest" && <SuggestView onQueued={() => { bumpQueue(); bumpGames(); go("queue"); }} />}
                {tab === "queue" && <QueueView refreshKey={queueVersion} onGo={go} />}
              </>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
