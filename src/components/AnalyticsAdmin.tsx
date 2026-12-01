import { useEffect, useState } from "react";
import { request } from "../platform/api";
interface AdminData {
  configured: boolean;
  message?: string;
  data?: { columns: string[]; results: unknown[][] };
  summary?: { columns: string[]; results: unknown[][] };
}
export default function AnalyticsAdmin() {
  const [days, setDays] = useState(7);
  const [game, setGame] = useState("all");
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setError("");
    void request<AdminData>(`admin?days=${days}&game=${game}`, { auth: true })
      .then((d) => {
        if (live) setData(d);
      })
      .catch((e) => {
        if (live) {
          setData(null);
          setError((e as Error).message);
        }
      });
    return () => {
      live = false;
    };
  }, [days, game]);
  return (
    <main className="analytics-admin platform-page">
      <h1>Arcade analytics.</h1>
      <p>
        Administrator access is checked by the server. Metrics are estimates
        from consenting visitors, not verified individual players.
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          {data && (
            <div className="analytics-filters">
              <label>
                Date range
                <select
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                >
                  <option value={1}>Today / last 24 hours</option>
                  <option value={7}>Last seven days</option>
                  <option value={30}>Last thirty days</option>
                </select>
              </label>
              <label>
                Game
                <select value={game} onChange={(e) => setGame(e.target.value)}>
                  <option value="all">All games</option>
                  <option value="terpguessr">TerpGuessr</option>
                  <option value="detective">Campus Detective</option>
                  <option value="clicker">Testudo Clicker</option>
                </select>
              </label>
            </div>
          )}
          {data?.configured ? (
            <div className="history-table">
              <h2>Visitor and gameplay metrics</h2>
              <p>
                Unique visitors are pseudonymous consenting browsers. Active
                visitor windows always show 1, 7, and 30 days; other metrics use
                the selected period. Session and referral metrics cover all
                games.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Segment</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {data.summary?.results.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>
                          {cell === null
                            ? "—"
                            : typeof cell === "number"
                              ? cell.toLocaleString(undefined, {
                                  maximumFractionDigits: 1,
                                })
                              : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <h2>Event details</h2>
              <table>
                <thead>
                  <tr>
                    {data.data?.columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.data?.results.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>{cell === null ? "—" : String(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.data?.results.length && (
                <p>No analytics events in this period.</p>
              )}
            </div>
          ) : (
            <p role="status">
              {data?.message || "Checking administrator access…"}
            </p>
          )}
        </>
      )}
    </main>
  );
}
