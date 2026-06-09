import { Html5QrcodeScanner } from "html5-qrcode";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export default function QRScannerModal({ isOpen, onClose }) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;

    const scanner = new Html5QrcodeScanner(
      "qr-reader",
      {
        fps: 10,
        qrbox: 250,
      },
      false,
    );

    scanner.render(
      (decodedText) => {
        try {
          const url = new URL(decodedText);

          const source = new URLSearchParams(url.search).get("source");

          if (!source) {
            alert("Invalid navigation QR code");
            return;
          }

          scanner.clear();

          onClose();

          navigate(`/dashboard?source=${encodeURIComponent(source)}`);
        } catch (err) {
          console.error("Invalid QR:", err);
        }
      },
      () => {},
    );

    return () => {
      scanner.clear().catch(() => {});
    };
  }, [isOpen, navigate, onClose]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        zIndex: 999999,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          color: "var(--text-1)",
          border: "1px solid var(--border)",
          padding: "1rem",
          borderRadius: "12px",
          width: "90%",
          maxWidth: "500px",
        }}
      >
        <h3>Scan QR Code</h3>

        <div id="qr-reader" />

        <button onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
