import { PLATFORM } from "../platform/config";
export function Brand() {
  return (
    <span className="brand">
      <img src="/arcade/logo.png" width="48" height="48" alt="" />
      <span>
        {PLATFORM.wordmark}
        <span className="brand-dot">.</span>
      </span>
    </span>
  );
}
