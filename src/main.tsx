import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import App from "./App";
import "./styles.css";
import "./arcade.css";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    {/* Vercel Web Analytics: anonymous page views, no cookies. Production
        builds only, so local dev and tests don't load the script. */}
    {import.meta.env.PROD && <Analytics />}
  </StrictMode>,
);
