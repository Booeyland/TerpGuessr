import { BoardTable, useLeaderboard } from "./Leaderboard";
export default function HubBoard({ onOpen }: { onOpen: () => void }) {
  const { data, error, loading } = useLeaderboard("arcade-daily");
  return (
    <section className="arcade-hub-board">
      <div className="section-topline">
        <h2>Today’s daily standings</h2>
        <button onClick={onOpen}>Leaderboards</button>
      </div>
      {loading && !data ? (
        <p className="muted">Loading standings…</p>
      ) : data ? (
        <>
          <BoardTable compact data={data} />
          <p className="muted">
            {data.verified
              ? "Server-scored results"
              : "Scores include locally reported play. Rankings are not verified."}
          </p>
        </>
      ) : (
        <p className="muted">
          {error
            ? "Online standings are unavailable. Your personal scores remain saved."
            : "No entries yet."}
        </p>
      )}
    </section>
  );
}
