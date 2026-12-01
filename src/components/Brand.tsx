export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 64 52" aria-hidden="true">
        <path
          d="M7 37a19 19 0 0 1 38 0H7m6 0v9m26-9v9"
          stroke="#f4c64f"
          strokeWidth="5"
          strokeLinecap="round"
          fill="#f4c64f"
        />
        <circle cx="49" cy="31" r="6" fill="#f4c64f" />
        <path
          d="M31 1a9 9 0 0 0-9 9c0 7 9 15 9 15s9-8 9-15a9 9 0 0 0-9-9"
          fill="#ee3835"
        />
        <circle cx="31" cy="10" r="3" fill="#131413" />
      </svg>
      <span>
        terpguessr<span className="brand-dot">.</span>
      </span>
    </span>
  );
}
