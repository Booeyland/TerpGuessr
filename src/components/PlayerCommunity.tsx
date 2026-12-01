import { PLATFORM } from "../platform/config";
import { useEffect, useState } from "react";
import { request, ensureRegistered } from "../platform/api";
import { track } from "../platform/analytics";
import { shareOrCopy } from "../platform/share";
type Group = {
  id: string;
  name: string;
  code: string;
  members: { name: string; score: number | null; you: boolean }[];
};
export default function PlayerCommunity() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({});
  async function refresh() {
    try {
      if (!(await ensureRegistered())) return;
      const data = await request<{ groups: Group[] }>("groups", { auth: true });
      setGroups(data.groups);
      const ref = await request<{
        code: string | null;
        counts: Record<string, number>;
      }>("referrals", { auth: true });
      setCounts(ref.counts);
      if (ref.code) setInvite(location.origin + "/?ref=" + ref.code);
    } catch {
      setNotice(
        "Community features are unavailable right now. Your games still work.",
      );
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function change(action: string) {
    try {
      await request("groups", {
        method: "POST",
        auth: true,
        body: { action, name, code },
      });
      setName("");
      setCode("");
      setNotice("Group updated.");
      await refresh();
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  return (
    <section className="player-community">
      <h2>Your people. Your choice.</h2>
      <p>
        Private groups are optional. Choose any name; you never need to publish
        a dorm, major, or affiliation.
      </p>
      <div className="community-forms">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void change("create");
          }}
        >
          <label>
            Private group name
            <input
              required
              minLength={2}
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button>Create private group</button>
        </form>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void change("join");
          }}
        >
          <label>
            Group invite code
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
            />
          </label>
          <button>Join group</button>
        </form>
      </div>
      {groups.map((g) => (
        <article key={g.id}>
          <h3>{g.name}</h3>
          <p>
            Invite code: <code>{g.code}</code>
          </p>
          <ol>
            {g.members.map((m, i) => (
              <li key={i}>
                <span>
                  {m.name}
                  {m.you ? " (you)" : ""}
                </span>
                <strong>
                  {m.score === null
                    ? "Daily trio incomplete"
                    : m.score.toLocaleString() + "/3,000"}
                </strong>
              </li>
            ))}
          </ol>
          <small>Today’s group standings include locally reported play.</small>
        </article>
      ))}
      <section className="referral-panel">
        <h2>Bring a friend to the arcade.</h2>
        <p>
          Invite credit is optional for your friend. A credited first game earns
          a cosmetic Campus Connector title. It never boosts scores.
        </p>
        <button
          onClick={async () => {
            try {
              await ensureRegistered();
              const r = await request<{ code: string }>("referrals", {
                method: "POST",
                auth: true,
                body: { action: "create" },
              });
              const url = location.origin + "/?ref=" + r.code;
              setInvite(url);
              track("referral_link_created");
              const shared = await shareOrCopy(
                "Join me at " + PLATFORM.name,
                url,
              );
              setNotice(
                shared === "copied"
                  ? "Invite copied."
                  : shared === "failed"
                    ? "Copy your invite below."
                    : "Invite ready.",
              );
            } catch (e) {
              setNotice((e as Error).message);
            }
          }}
        >
          Create my invite link
        </button>
        {invite && (
          <label>
            Personal invite link
            <input readOnly value={invite} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <dl>
          <div>
            <dt>Credited opens</dt>
            <dd>{counts.opens || 0}</dd>
          </div>
          <div>
            <dt>New players</dt>
            <dd>{counts.newPlayers || 0}</dd>
          </div>
          <div>
            <dt>First games</dt>
            <dd>{counts.completed || 0}</dd>
          </div>
          <div>
            <dt>Returning friends</dt>
            <dd>{counts.returning || 0}</dd>
          </div>
        </dl>
        {(counts.completed || 0) > 0 && (
          <p className="new-best">Campus Connector unlocked</p>
        )}
      </section>
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
