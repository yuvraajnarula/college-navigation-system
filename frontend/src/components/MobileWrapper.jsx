import "./theme.css";

function MobileWrapper({ children }) {
  return (
    <>
      <div
        style={{
          display: "none",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: "1rem",
          width: "100vw",
          height: "100vh",
          background: "var(--bg)",
          color: "var(--text-1)",
        }}
        className="desktop-block"
      >
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="5" y="2" width="14" height="20" rx="2" />
          <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
        </svg>
        <p style={{ fontFamily: "var(--font-body)", fontSize: "0.9375rem", color: "var(--text-2)", textAlign: "center", maxWidth: 240 }}>
          This app is designed for mobile. Please open it on your phone.
        </p>
      </div>

      <div className="mobile-block" style={{ width: "100%", minHeight: "100dvh" }}>
        {children}
      </div>

      <style>{`
        @media (min-width: 768px) {
          .desktop-block { display: flex !important; }
          .mobile-block  { display: none !important; }
        }
      `}</style>
    </>
  );
}

export default MobileWrapper;