import { useState } from "react";
import { acceptReferral } from "../platform/referrals";
export default function ReferralNotice() {
  const [code, setCode] = useState(() =>
    new URLSearchParams(location.search).get("ref"),
  );
  const [notice, setNotice] = useState("");
  if (!code || !/^[a-f0-9]{16}$/.test(code)) return null;
  return (
    <aside className="referral-notice">
      <p>
        A friend invited you. Credit their invite? This optional feature counts
        your visit and first completed game using a random browser identifier.
      </p>
      <button onClick={() => setCode(null)}>Skip credit</button>
      <button
        onClick={async () => {
          try {
            await acceptReferral(code);
            setCode(null);
          } catch {
            setNotice("Invite credit is unavailable. You can still play.");
          }
        }}
      >
        Credit this invite
      </button>
      {notice && <p role="status">{notice}</p>}
    </aside>
  );
}
