import { useEffect, useState } from "react";
import { PLATFORM } from "../platform/config";
import {
  analyticsConsent,
  bootstrapAnalytics,
  CONSENT_EVENT,
  setAnalyticsConsent,
} from "../platform/analytics";
export default function AnalyticsConsent({
  onPrivacy,
}: {
  onPrivacy: () => void;
}) {
  const [consent, setConsent] = useState(analyticsConsent);
  useEffect(() => {
    const update = () => {
      setConsent(analyticsConsent());
      bootstrapAnalytics();
    };
    window.addEventListener(CONSENT_EVENT, update);
    bootstrapAnalytics();
    return () => window.removeEventListener(CONSENT_EVENT, update);
  }, []);
  useEffect(() => {
    if (
      consent !== "accepted" ||
      !import.meta.env.PROD ||
      import.meta.env.VITE_ENABLE_VERCEL_ANALYTICS !== "true" ||
      navigator.webdriver ||
      ["localhost", "127.0.0.1"].includes(location.hostname)
    )
      return;
    let live = true;
    void import("@vercel/analytics")
      .then(({ inject }) => {
        if (live && analyticsConsent() === "accepted")
          inject({
            beforeSend: (event) => {
              if (analyticsConsent() !== "accepted") return null;
              const url = new URL(event.url);
              url.search = "";
              url.hash = "";
              return { ...event, url: url.toString() };
            },
          });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [consent]);
  if (
    consent ||
    !(
      import.meta.env.VITE_ENABLE_ANALYTICS === "true" ||
      import.meta.env.VITE_ENABLE_VERCEL_ANALYTICS === "true"
    )
  )
    return null;
  return (
    <aside className="consent-banner" aria-label="Optional analytics">
      <p>
        Help improve {PLATFORM.name} with optional usage analytics. No
        recordings or player names.{" "}
        <button className="text-button" onClick={onPrivacy}>
          Privacy details
        </button>
      </p>
      <button onClick={() => setAnalyticsConsent("declined")}>No thanks</button>
      <button
        className="primary"
        onClick={() => setAnalyticsConsent("accepted")}
      >
        Allow analytics
      </button>
    </aside>
  );
}
