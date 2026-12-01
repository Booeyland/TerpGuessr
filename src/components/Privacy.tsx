import { useState } from "react";
import { PLATFORM } from "../platform/config";
import { analyticsConsent, setAnalyticsConsent } from "../platform/analytics";
export default function Privacy() {
  const [consent, setConsent] = useState(analyticsConsent);
  return (
    <main className="privacy-page platform-page">
      <h1>Your play. Your choice.</h1>
      <p>
        {PLATFORM.name} is an independent student project. This policy describes
        the current platform, not university services.
      </p>
      <h2>Game saves and player profiles</h2>
      <p>
        Scores, game sessions, preferences, and Clicker progress are saved in
        your browser. If the profile service is connected, your nickname and a
        private player-code credential identify your profile. Completed results
        and game saves can be backed up to that service. Public leaderboards
        display your chosen nickname and scores. Private group information is
        available to members only. Keep your recovery code private.
      </p>
      <h2>Optional usage analytics</h2>
      <p>
        When you allow analytics, PostHog measures visits, game starts and
        completions, duration, daily participation, and sharing. An anonymous
        random browser identifier helps estimate return visits. These estimates
        are not verified individual people. Vercel Analytics may measure page
        views. We do not send your player name, recovery code, email, input
        text, private groups, exact location, or game-save contents to these
        analytics services. Session recording, autocapture, and automatic
        error/session recordings are disabled.
      </p>
      <p>
        Analytics are off before you choose. Declining or withdrawing permission
        stops new events. Data already sent cannot be recalled by changing this
        setting. Network providers may process connection information under
        their own privacy terms. No analytics account or permission is required
        to play.
      </p>
      <div className="button-row left">
        <button
          aria-pressed={consent === "declined"}
          onClick={() => {
            setAnalyticsConsent("declined");
            setConsent("declined");
          }}
        >
          Turn off optional analytics
        </button>
        <button
          aria-pressed={consent === "accepted"}
          onClick={() => {
            setAnalyticsConsent("accepted");
            setConsent("accepted");
          }}
        >
          Allow optional analytics
        </button>
      </div>
      <p role="status">
        Your choice:{" "}
        {consent === "accepted"
          ? "allowed"
          : consent === "declined"
            ? "off"
            : "not selected (off)"}
      </p>
      <h2>Invites and sharing</h2>
      <p>
        Friend challenge links contain a random seed, game rules, and reported
        round scores. They contain no answers or account credentials. Treat both
        players’ scores as reported play. Referral attribution is optional: an
        invited visitor chooses whether to credit an invite. Accepted invites
        use a random browser identifier and first-game completion to count
        referrals. Rewards are cosmetic. Downloaded result cards contain only
        the information shown in the preview and the site address.
      </p>
      <h2>Your controls</h2>
      <p>
        Use game options and local editors to export saves and collections.
        Settings controls your profile backup and analytics preferences. Clear
        this site’s browser storage to remove local data; export a backup first.
        Browser clearing does not delete a server profile or previously
        submitted public scores. For server-data removal, contact the site
        operator using the hosting project’s support channel and provide your
        player ID through a private channel, never your recovery code publicly.
        This student project currently has no automated account-deletion portal.
      </p>
      <p>Policy version: December 1, 2026.</p>
    </main>
  );
}
