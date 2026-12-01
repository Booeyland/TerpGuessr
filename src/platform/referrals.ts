import { easternDay } from "../logic";
import { readJSON, writeJSON } from "../storage";
import { request } from "./api";
import { track } from "./analytics";
const KEY = "terp-arcade:referral:v1";
interface Attribution {
  code: string;
  visitor: string;
  day: string;
}
export async function acceptReferral(code: string) {
  const old = readJSON<Attribution | null>(KEY, null);
  const value = {
    code,
    visitor: old?.visitor || crypto.randomUUID(),
    day: easternDay(),
  };
  await request("referrals", {
    method: "POST",
    body: { action: "open", ...value },
  });
  writeJSON(KEY, value);
  track("referral_link_opened");
}
export function watchReferrals() {
  const value = readJSON<Attribution | null>(KEY, null);
  const complete = () => {
    const current = readJSON<Attribution | null>(KEY, null);
    if (!current) return;
    void request<{ credited: boolean }>("referrals", {
      method: "POST",
      auth: true,
      body: { action: "complete", ...current },
    })
      .then((result) => {
        if (result.credited) track("referral_conversion");
      })
      .catch(() => {});
  };
  window.addEventListener("terp-arcade:game-completed", complete);
  if (value && value.day !== easternDay())
    void request("referrals", {
      method: "POST",
      body: { action: "return", ...value },
    }).catch(() => {});
  return () =>
    window.removeEventListener("terp-arcade:game-completed", complete);
}
