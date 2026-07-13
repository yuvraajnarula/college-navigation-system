import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

import {
  getNavigationTrend,
  getPopularDestinations,
  getQrTrend,
  getTrafficDistribution,
} from "../api";

// ─── MOCK DATA ───────────────────────────────────────────────────────────────
const MOCK = {
  kpis: {
    activeUsers: { value: 1284, trend: +12.4, label: "Active Users" },
    navigationsToday: { value: 3841, trend: +8.1, label: "Navigations Today" },
    qrScans: { value: 672, trend: -3.2, label: "QR Scans" },
    activeEvents: { value: 5, trend: +2, label: "Active Events" },
    mostVisited: {
      value: "Central Library",
      trend: null,
      label: "Most Visited",
    },
  },
  navOverTime: [
    { time: "00:00", value: 12 },
    { time: "02:00", value: 5 },
    { time: "04:00", value: 3 },
    { time: "06:00", value: 18 },
    { time: "08:00", value: 142 },
    { time: "10:00", value: 310 },
    { time: "12:00", value: 287 },
    { time: "14:00", value: 340 },
    { time: "16:00", value: 298 },
    { time: "18:00", value: 204 },
    { time: "20:00", value: 98 },
    { time: "22:00", value: 44 },
  ],
  popularDests: [
    { name: "Central Library", count: 841, pct: 82 },
    { name: "Block 1 – CS Dept", count: 712, pct: 70 },
    { name: "Boys Hostel A", count: 543, pct: 53 },
    { name: "Cafeteria / KNS", count: 489, pct: 48 },
    { name: "Parking Zone B", count: 321, pct: 31 },
    { name: "Admin Block", count: 198, pct: 19 },
  ],
  trafficDist: [
    { zone: "North Campus", pct: 38 },
    { zone: "South Campus", pct: 27 },
    { zone: "East Wing", pct: 21 },
    { zone: "West Wing", pct: 14 },
  ],
  events: [
    {
      id: 1,
      name: "Cultural Fest",
      location: "Main Ground",
      date: "2026-06-12",
      status: "live",
      attendees: 1240,
      category: "Cultural",
    },
    {
      id: 2,
      name: "Tech Symposium",
      location: "Block 1 Auditorium",
      date: "2026-06-15",
      status: "upcoming",
      attendees: 480,
      category: "Academic",
    },
    {
      id: 3,
      name: "Sports Day",
      location: "Sports Complex",
      date: "2026-06-20",
      status: "upcoming",
      attendees: 900,
      category: "Sports",
    },
    {
      id: 4,
      name: "Alumni Meet",
      location: "Conference Hall",
      date: "2026-05-30",
      status: "ended",
      attendees: 340,
      category: "Social",
    },
    {
      id: 5,
      name: "Hackathon 2026",
      location: "CS Lab Block",
      date: "2026-06-18",
      status: "upcoming",
      attendees: 200,
      category: "Tech",
    },
  ],
  qrCodes: [
    {
      id: 1,
      location: "Central Library – Main Gate",
      status: "active",
      generated: "2026-06-01",
      scans: 334,
    },
    {
      id: 2,
      location: "Block 1 – Ground Floor",
      status: "active",
      generated: "2026-06-01",
      scans: 278,
    },
    {
      id: 3,
      location: "Boys Hostel A",
      status: "active",
      generated: "2026-05-20",
      scans: 190,
    },
    {
      id: 4,
      location: "Parking Zone B",
      status: "inactive",
      generated: "2026-04-10",
      scans: 44,
    },
    {
      id: 5,
      location: "Cafeteria Entrance",
      status: "active",
      generated: "2026-06-05",
      scans: 411,
    },
    {
      id: 6,
      location: "Admin Block Reception",
      status: "regenerating",
      generated: "2026-06-09",
      scans: 82,
    },
  ],
  locations: [
    {
      id: 1,
      name: "Central Library",
      type: "Academic",
      floor: "G + 3",
      building: "Library Block",
      status: "active",
      lastUpdated: "2026-06-01",
    },
    {
      id: 2,
      name: "Boys Hostel A",
      type: "Residential",
      floor: "G + 4",
      building: "Hostel Wing",
      status: "active",
      lastUpdated: "2026-05-15",
    },
    {
      id: 3,
      name: "CS Department",
      type: "Academic",
      floor: "G + 2",
      building: "Block 1",
      status: "active",
      lastUpdated: "2026-06-03",
    },
    {
      id: 4,
      name: "Parking Zone B",
      type: "Utility",
      floor: "Open",
      building: "South Gate",
      status: "active",
      lastUpdated: "2026-05-28",
    },
    {
      id: 5,
      name: "Cafeteria KNS",
      type: "Dining",
      floor: "G",
      building: "Central Block",
      status: "maintenance",
      lastUpdated: "2026-06-10",
    },
    {
      id: 6,
      name: "Sports Complex",
      type: "Recreation",
      floor: "Open",
      building: "North Campus",
      status: "active",
      lastUpdated: "2026-06-02",
    },
  ],
  activityFeed: [
    {
      id: 1,
      type: "navigation",
      user: "Riya M.",
      action: "Navigation started",
      detail: "Library → Block 1",
      time: "2 min ago",
    },
    {
      id: 2,
      type: "qr",
      user: "Arjun K.",
      action: "QR Scanned",
      detail: "Cafeteria Entrance",
      time: "4 min ago",
    },
    {
      id: 3,
      type: "event",
      user: "Admin",
      action: "Event Created",
      detail: "Hackathon 2026",
      time: "18 min ago",
    },
    {
      id: 4,
      type: "navigation",
      user: "Sneha P.",
      action: "Navigation started",
      detail: "Hostel A → Library",
      time: "23 min ago",
    },
    {
      id: 5,
      type: "qr",
      user: "Vikram R.",
      action: "QR Scanned",
      detail: "Block 1 Ground Floor",
      time: "31 min ago",
    },
    {
      id: 6,
      type: "event",
      user: "Admin",
      action: "Event Updated",
      detail: "Cultural Fest – status set to Live",
      time: "1 hr ago",
    },
    {
      id: 7,
      type: "navigation",
      user: "Meena T.",
      action: "Navigation started",
      detail: "Parking B → Admin Block",
      time: "1 hr ago",
    },
    {
      id: 8,
      type: "qr",
      user: "Dev S.",
      action: "QR Scanned",
      detail: "Library Main Gate",
      time: "2 hr ago",
    },
  ],
  monitoring: {
    api: { status: "healthy", latency: "42ms", uptime: "99.97%" },
    sessions: { active: 312, peak: 890 },
    responseTime: { p50: "38ms", p95: "112ms", p99: "204ms" },
    navRequests: { total: 3841, errors: 4, errorRate: "0.10%" },
  },
};

// ─── THEME ───────────────────────────────────────────────────────────────────
const themes = {
  dark: {
    bg: "#0f172a",
    bgCard: "rgba(255,255,255,0.04)",
    bgCardHover: "rgba(255,255,255,0.07)",
    bgSidebar: "#0b1120",
    bgInput: "rgba(255,255,255,0.06)",
    border: "rgba(255,255,255,0.08)",
    borderHover: "rgba(59,130,246,0.4)",
    text: "#f1f5f9",
    textMuted: "#64748b",
    textSecondary: "#94a3b8",
    accent: "#3b82f6",
    accentBg: "rgba(59,130,246,0.15)",
    success: "#22c55e",
    successBg: "rgba(34,197,94,0.12)",
    warning: "#f59e0b",
    warningBg: "rgba(245,158,11,0.12)",
    error: "#ef4444",
    errorBg: "rgba(239,68,68,0.12)",
    scrollbar: "#1e293b",
    modalBg: "#111827",
  },
  light: {
    bg: "#f8fafc",
    bgCard: "#ffffff",
    bgCardHover: "#f1f5f9",
    bgSidebar: "#ffffff",
    bgInput: "#f1f5f9",
    border: "#e2e8f0",
    borderHover: "rgba(59,130,246,0.5)",
    text: "#0f172a",
    textMuted: "#94a3b8",
    textSecondary: "#64748b",
    accent: "#3b82f6",
    accentBg: "rgba(59,130,246,0.08)",
    success: "#16a34a",
    successBg: "rgba(22,163,74,0.08)",
    warning: "#d97706",
    warningBg: "rgba(217,119,6,0.08)",
    error: "#dc2626",
    errorBg: "rgba(220,38,38,0.08)",
    scrollbar: "#e2e8f0",
    modalBg: "#ffffff",
  },
};

// ─── ICONS ───────────────────────────────────────────────────────────────────
const Icon = ({ name, size = 16, color = "currentColor" }) => {
  const icons = {
    dashboard: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
    analytics: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
    events: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
    qr: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="3" width="6" height="6" rx="1" />
        <rect x="15" y="3" width="6" height="6" rx="1" />
        <rect x="3" y="15" width="6" height="6" rx="1" />
        <path d="M15 15h2v2h-2zM19 15h2v2h-2zM15 19h2v2h-2zM19 19h2v2h-2z" />
      </svg>
    ),
    location: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
    monitor: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    ),
    activity: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
    ),
    users: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    sun: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="5" />
        <line x1="12" y1="1" x2="12" y2="3" />
        <line x1="12" y1="21" x2="12" y2="23" />
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
        <line x1="1" y1="12" x2="3" y2="12" />
        <line x1="21" y1="12" x2="23" y2="12" />
        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
        <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
      </svg>
    ),
    moon: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    ),
    plus: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
    ),
    edit: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
      </svg>
    ),
    trash: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      </svg>
    ),
    eye: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
    download: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
    ),
    refresh: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="23 4 23 10 17 10" />
        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
      </svg>
    ),
    close: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    ),
    search: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    ),
    menu: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="3" y1="12" x2="21" y2="12" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <line x1="3" y1="18" x2="21" y2="18" />
      </svg>
    ),
    arrowUp: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="12" y1="19" x2="12" y2="5" />
        <polyline points="5 12 12 5 19 12" />
      </svg>
    ),
    arrowDown: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="12" y1="5" x2="12" y2="19" />
        <polyline points="19 12 12 19 5 12" />
      </svg>
    ),
    navigate: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polygon points="3 11 22 2 13 21 11 13 3 11" />
      </svg>
    ),
    bell: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    ),
    upload: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="16 16 12 12 8 16" />
        <line x1="12" y1="12" x2="12" y2="21" />
        <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
      </svg>
    ),
    chevronRight: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="9 18 15 12 9 6" />
      </svg>
    ),
    signal: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="1.05" y1="12" x2="1.05" y2="12.01" />
        <path d="M4.05 9a5 5 0 0 1 7.07 0" />
        <path d="M1.05 6a9 9 0 0 1 12.73 0" />
        <path d="M7.05 12a1 1 0 0 1 1 0" />
      </svg>
    ),
    cpu: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <rect x="9" y="9" width="6" height="6" />
        <line x1="9" y1="1" x2="9" y2="4" />
        <line x1="15" y1="1" x2="15" y2="4" />
        <line x1="9" y1="20" x2="9" y2="23" />
        <line x1="15" y1="20" x2="15" y2="23" />
        <line x1="20" y1="9" x2="23" y2="9" />
        <line x1="20" y1="14" x2="23" y2="14" />
        <line x1="1" y1="9" x2="4" y2="9" />
        <line x1="1" y1="14" x2="4" y2="14" />
      </svg>
    ),
    filter: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
      </svg>
    ),
    check: (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
    ),
  };
  return icons[name] || null;
};

// ─── MINI SPARKLINE ──────────────────────────────────────────────────────────
const Sparkline = ({ data, color, width = 80, height = 28 }) => {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / (max - min || 1)) * height * 0.85 - 2;
      return `${x},${y}`;
    })
    .join(" ");
  
  if (isLoading) {
    return (
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh'}}>
        <div>Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: t.bg}}>
        <div style={{width: 360, padding: 24, borderRadius: 12, background: t.bgCard, boxShadow: '0 6px 20px rgba(0,0,0,0.12)'}}>
          <h3 style={{marginBottom: 8, color: t.text}}>Admin Login</h3>
          <p style={{marginBottom: 12, color: t.textMuted, fontSize: 13}}>Enter admin credentials to access the console</p>
          <form onSubmit={handleAdminLogin}>
            <div style={{marginBottom: 8}}>
              <input value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="Email" style={{width: '100%', padding: '10px 12px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.bgInput, color: t.text}} />
            </div>
            <div style={{marginBottom: 12}}>
              <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Password" style={{width: '100%', padding: '10px 12px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.bgInput, color: t.text}} />
            </div>
            {adminError && <div style={{color: 'var(--error, #ef4444)', marginBottom: 8}}>{adminError}</div>}
            <div style={{display: 'flex', justifyContent: 'flex-end'}}>
              <button disabled={adminSubmitting} type="submit" style={{background: t.accent, color: '#fff', border: 'none', padding: '10px 14px', borderRadius: 8, cursor: 'pointer'}}>{adminSubmitting ? 'Signing in...' : 'Sign in'}</button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ overflow: "visible" }}
    >
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.8"
      />
    </svg>
  );
};

// ─── BAR CHART ───────────────────────────────────────────────────────────────
const BarChart = ({ data, t }) => {
  const max = Math.max(...data.map((d) => d.value));
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 6,
        height: 120,
        padding: "0 4px",
      }}
    >
      {data.map((d, i) => (
        <div
          key={i}
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 4,
          }}
        >
          <div
            style={{
              width: "100%",
              background: `${t.accent}30`,
              borderRadius: 4,
              height: Math.max(4, (d.value / max) * 100),
              position: "relative",
              overflow: "hidden",
              transition: "height 0.6s ease",
            }}
          >
            <div
              style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                background: `linear-gradient(to top, ${t.accent}, ${t.accent}80)`,
                height: "100%",
                borderRadius: 4,
              }}
            />
          </div>
          <span
            style={{ fontSize: 9, color: t.textMuted, whiteSpace: "nowrap" }}
          >
            {d.time}
          </span>
        </div>
      ))}
    </div>
  );
};

// ─── HORIZONTAL BAR ──────────────────────────────────────────────────────────
const HBar = ({ label, pct, count, t }) => (
  <div style={{ marginBottom: 12 }}>
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        marginBottom: 5,
      }}
    >
      <span style={{ fontSize: 12, color: t.text }}>{label}</span>
      <span style={{ fontSize: 12, color: t.textMuted }}>
        {count.toLocaleString()}
      </span>
    </div>
    <div
      style={{
        background: t.border,
        borderRadius: 99,
        height: 5,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          background: t.accent,
          height: "100%",
          borderRadius: 99,
          transition: "width 0.8s ease",
        }}
      />
    </div>
  </div>
);

// ─── PIE DONUT PLACEHOLDER ───────────────────────────────────────────────────
const DonutChart = ({ data, t }) => {
  const colors = [t.accent, "#22c55e", "#f59e0b", "#a855f7"];
  let cum = 0;
  const r = 52,
    cx = 70,
    cy = 70,
    stroke = 18;
  const circ = 2 * Math.PI * r;
  const segments = data.map((d, i) => {
    const len = (d.pct / 100) * circ;
    const dash = `${len - 1} ${circ - len + 1}`;
    const offset = (-cum / 100) * circ - circ / 4;
    cum += d.pct;
    return {
      dash,
      offset,
      color: colors[i % colors.length],
      label: d.zone,
      pct: d.pct,
    };
  });
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 20,
        flexWrap: "wrap",
      }}
    >
      <svg width={140} height={140} viewBox="0 0 140 140">
        {segments.map((s, i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={stroke}
            strokeDasharray={s.dash}
            strokeDashoffset={s.offset}
            strokeLinecap="round"
            style={{ transition: "stroke-dasharray 0.8s ease" }}
          />
        ))}
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          fill={t.text}
          fontSize="18"
          fontWeight="700"
        >
          {data.length}
        </text>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          fill={t.textMuted}
          fontSize="10"
        >
          destinations
        </text>
      </svg>
      <div style={{ flex: 1, minWidth: 120 }}>
        {segments.map((s, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: s.color,
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: 12, color: t.text, flex: 1 }}>
              {s.label}
            </span>
            <span style={{ fontSize: 12, color: t.textMuted, fontWeight: 600 }}>
              {s.pct}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

// ─── STATUS BADGE ─────────────────────────────────────────────────────────────
const Badge = ({ status, t }) => {
  const map = {
    live: { bg: t.successBg, color: t.success, label: "Live" },
    active: { bg: t.successBg, color: t.success, label: "Active" },
    upcoming: { bg: t.accentBg, color: t.accent, label: "Upcoming" },
    ended: { bg: t.border, color: t.textMuted, label: "Ended" },
    inactive: { bg: t.border, color: t.textMuted, label: "Inactive" },
    maintenance: { bg: t.warningBg, color: t.warning, label: "Maintenance" },
    regenerating: { bg: t.warningBg, color: t.warning, label: "Regenerating" },
    healthy: { bg: t.successBg, color: t.success, label: "Healthy" },
    degraded: { bg: t.warningBg, color: t.warning, label: "Degraded" },
  };
  const s = map[status] || map.inactive;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "3px 10px",
        borderRadius: 99,
        background: s.bg,
        color: s.color,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: "0.03em",
      }}
    >
      <span
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: s.color,
        }}
      />
      {s.label}
    </span>
  );
};

// ─── CARD ─────────────────────────────────────────────────────────────────────
const Card = ({ children, t, style = {}, hover = false, onClick }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered && hover ? t.bgCardHover : t.bgCard,
        border: `1px solid ${hovered && hover ? t.borderHover : t.border}`,
        borderRadius: 14,
        padding: 20,
        transition: "all 0.2s ease",
        cursor: onClick ? "pointer" : "default",
        ...style,
      }}
    >
      {children}
    </div>
  );
};

// ─── INPUT ───────────────────────────────────────────────────────────────────
const Input = ({
  label,
  type = "text",
  placeholder,
  t,
  value,
  onChange,
  icon,
  style = {},
}) => (
  <div style={{ marginBottom: 16, ...style }}>
    {label && (
      <label
        style={{
          display: "block",
          fontSize: 12,
          color: t.textSecondary,
          marginBottom: 6,
          fontWeight: 500,
        }}
      >
        {label}
      </label>
    )}
    <div style={{ position: "relative" }}>
      {icon && (
        <div
          style={{
            position: "absolute",
            left: 12,
            top: "50%",
            transform: "translateY(-50%)",
            color: t.textMuted,
          }}
        >
          {icon}
        </div>
      )}
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        style={{
          width: "100%",
          padding: icon ? "10px 14px 10px 38px" : "10px 14px",
          background: t.bgInput,
          border: `1px solid ${t.border}`,
          borderRadius: 10,
          color: t.text,
          fontSize: 13,
          outline: "none",
          boxSizing: "border-box",
          transition: "border-color 0.2s",
        }}
        onFocus={(e) => (e.target.style.borderColor = t.accent)}
        onBlur={(e) => (e.target.style.borderColor = t.border)}
      />
    </div>
  </div>
);

// ─── BUTTON ──────────────────────────────────────────────────────────────────
const Btn = ({
  children,
  variant = "primary",
  size = "md",
  onClick,
  t,
  icon,
  style = {},
}) => {
  const [hov, setHov] = useState(false);
  const sz = {
    sm: { padding: "6px 12px", fontSize: 12 },
    md: { padding: "9px 18px", fontSize: 13 },
    lg: { padding: "12px 24px", fontSize: 14 },
  }[size];
  const v = {
    primary: {
      background: hov ? "#2563eb" : t.accent,
      color: "#fff",
      border: "none",
    },
    secondary: {
      background: hov ? t.bgCardHover : t.bgInput,
      color: t.text,
      border: `1px solid ${t.border}`,
    },
    ghost: {
      background: hov ? t.bgInput : "transparent",
      color: t.textSecondary,
      border: "none",
    },
    danger: {
      background: hov ? "#b91c1c" : t.errorBg,
      color: t.error,
      border: `1px solid ${t.errorBg}`,
    },
    success: {
      background: hov ? "#15803d" : t.successBg,
      color: t.success,
      border: `1px solid ${t.successBg}`,
    },
  }[variant];
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        borderRadius: 9,
        fontWeight: 600,
        cursor: "pointer",
        transition: "all 0.18s ease",
        ...sz,
        ...v,
        ...style,
      }}
    >
      {icon && <Icon name={icon} size={13} color="currentColor" />}
      {children}
    </button>
  );
};

// ─── SKELETON ────────────────────────────────────────────────────────────────
const Skel = ({ w = "100%", h = 16, radius = 8, t }) => (
  <div
    style={{
      width: w,
      height: h,
      borderRadius: radius,
      background: `linear-gradient(90deg, ${t.border} 25%, ${t.bgCardHover} 50%, ${t.border} 75%)`,
      backgroundSize: "200% 100%",
      animation: "shimmer 1.5s infinite",
    }}
  />
);

// ─── MODAL ───────────────────────────────────────────────────────────────────
const Modal = ({ open, onClose, title, children, t }) => {
  if (!open) return null;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0,0,0,0.5)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: t.modalBg,
          border: `1px solid ${t.border}`,
          borderRadius: 18,
          padding: 28,
          width: "100%",
          maxWidth: 560,
          maxHeight: "90vh",
          overflowY: "auto",
          boxShadow: "0 25px 60px rgba(0,0,0,0.35)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 24,
          }}
        >
          <h2
            style={{ margin: 0, fontSize: 18, fontWeight: 700, color: t.text }}
          >
            {title}
          </h2>
          <button
            onClick={onClose}
            style={{
              background: t.bgInput,
              border: "none",
              borderRadius: 8,
              width: 32,
              height: 32,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="close" size={16} color={t.textMuted} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

// ─── TOAST ───────────────────────────────────────────────────────────────────
const Toast = ({ toasts, t }) => (
  <div
    style={{
      position: "fixed",
      top: 20,
      right: 20,
      zIndex: 2000,
      display: "flex",
      flexDirection: "column",
      gap: 8,
    }}
  >
    {toasts.map((toast) => (
      <div
        key={toast.id}
        style={{
          background: t.modalBg,
          border: `1px solid ${toast.type === "success" ? t.success : toast.type === "error" ? t.error : t.border}`,
          borderRadius: 12,
          padding: "12px 18px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
          animation: "slideIn 0.3s ease",
          minWidth: 280,
          opacity: 1,
          backdropFilter: "none",
        }}
      >
        <div
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background:
              toast.type === "success"
                ? t.success
                : toast.type === "error"
                  ? t.error
                  : t.accent,
            flexShrink: 0,
          }}
        />
        <span style={{ color: t.text, fontSize: 13, fontWeight: 500 }}>
          {toast.message}
        </span>
      </div>
    ))}
  </div>
);

// ─── KPI CARD ────────────────────────────────────────────────────────────────
const KpiCard = ({ kpi, t, loading }) => {
  const trendUp = kpi.trend > 0;
  const sparkData = Array.from(
    { length: 12 },
    (_, i) => Math.random() * 40 + 30 + i * 5,
  );
  return (
    <Card t={t} style={{ position: "relative", overflow: "hidden" }}>
      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Skel w="60%" h={12} t={t} />
          <Skel w="40%" h={28} t={t} />
          <Skel w="80%" h={10} t={t} />
        </div>
      ) : (
        <>
          <div
            style={{
              fontSize: 11,
              color: t.textMuted,
              fontWeight: 500,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              marginBottom: 8,
            }}
          >
            {kpi.label}
          </div>
          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: t.text,
              letterSpacing: "-0.03em",
              marginBottom: 6,
            }}
          >
            {typeof kpi.value === "number"
              ? kpi.value.toLocaleString()
              : kpi.value}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            {kpi.trend !== null ? (
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span
                  style={{
                    color: trendUp ? t.success : t.error,
                    fontSize: 11,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                  }}
                >
                  <Icon
                    name={trendUp ? "arrowUp" : "arrowDown"}
                    size={10}
                    color={trendUp ? t.success : t.error}
                  />
                  {Math.abs(kpi.trend)}%
                </span>
                <span style={{ color: t.textMuted, fontSize: 11 }}>
                  vs yesterday
                </span>
              </div>
            ) : (
              <span style={{ fontSize: 11, color: t.textMuted }}>
                All-time top
              </span>
            )}
            <Sparkline
              data={sparkData}
              color={trendUp !== false ? t.accent : t.error}
            />
          </div>
        </>
      )}
    </Card>
  );
};

// ─── NAV ITEM ─────────────────────────────────────────────────────────────────
const NavItem = ({ label, icon, active, onClick, t, badge }) => {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "9px 12px",
        borderRadius: 9,
        cursor: "pointer",
        background: active ? t.accentBg : hov ? t.bgInput : "transparent",
        color: active ? t.accent : hov ? t.text : t.textSecondary,
        transition: "all 0.15s ease",
        marginBottom: 2,
        border: `1px solid ${active ? `${t.accent}30` : "transparent"}`,
      }}
    >
      <Icon
        name={icon}
        size={15}
        color={active ? t.accent : hov ? t.text : t.textSecondary}
      />
      <span style={{ fontSize: 13, fontWeight: active ? 600 : 500, flex: 1 }}>
        {label}
      </span>
      {badge && (
        <span
          style={{
            fontSize: 10,
            background: t.accent,
            color: "#fff",
            borderRadius: 99,
            padding: "1px 6px",
            fontWeight: 700,
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
};

// ─── OVERVIEW PAGE ───────────────────────────────────────────────────────────
const OverviewPage = ({ t, loading }) => {
  const [stats, setStats] = useState(null);
  const [popularDestinations, setPopularDestinations] = useState([]);
  const [navigationTrend, setNavigationTrend] = useState([]);

  const loadStats = async () => {
    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/dashboard/stats`);

      const data = await res.json();

      setStats(data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadPopularDestinations = async () => {
    try {
      const res = await fetch(
        `${process.env.REACT_APP_API_URL}/dashboard/popular-destinations`,
      );

      const data = await res.json();
      console.log("POPULAR DESTINATIONS:", data);
      setPopularDestinations(data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadNavigationTrend = async () => {
    try {
      const res = await fetch(
        `${process.env.REACT_APP_API_URL}/dashboard/navigation-trend`,
      );

      const data = await res.json();

      console.log("NAVIGATION TREND:", data);

      setNavigationTrend(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const loadAllData = async () => {
      await Promise.all([
        loadStats(),
        loadPopularDestinations(),
        loadNavigationTrend(),
      ]);
    };

    loadAllData();
  }, []);

  const kpis = [
    {
      label: "Total Users",
      value: stats?.total_users ?? 0,
      trend: null,
    },
    {
      label: "Active Sessions",
      value: stats?.active_sessions ?? 0,
      trend: null,
    },
    {
      label: "Events",
      value: stats?.total_events ?? 0,
      trend: null,
    },
    {
      label: "QR Codes",
      value: stats?.total_qr_codes ?? 0,
      trend: null,
    },
  ];

  const navChartData = navigationTrend.map((item) => ({
    time: new Date(item.date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    }),
    value: item.count,
  }));

  return (
    <div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 12,
          marginBottom: 20,
        }}
      >
        {kpis.map((kpi, i) => (
          <KpiCard key={i} kpi={kpi} t={t} loading={loading} />
        ))}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          marginBottom: 16,
        }}
        className="two-col"
      >
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 4,
            }}
          >
            Navigations Over Time
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 16 }}>
            Today · Hourly breakdown
          </div>
          <BarChart data={navChartData} t={t} />
        </Card>
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 4,
            }}
          >
            Destination Distribution
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 16 }}>
            Based on navigation requests
          </div>
          {popularDestinations.length > 0 ? (
            <DonutChart
              data={popularDestinations.map((d) => {
                const total = popularDestinations.reduce(
                  (sum, item) => sum + item.count,
                  0,
                );

                return {
                  zone: d.destination,
                  pct: total > 0 ? Math.round((d.count / total) * 100) : 0,
                };
              })}
              t={t}
            />
          ) : (
            <div
              style={{
                height: 220,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: t.textMuted,
              }}
            >
              Loading...
            </div>
          )}
        </Card>
      </div>
      <Card t={t}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: t.text,
            marginBottom: 4,
          }}
        >
          Popular Destinations
        </div>
        <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 20 }}>
          By navigation count today
        </div>
        {popularDestinations.length > 0 ? (
          popularDestinations.map((d, i) => (
            <HBar
              key={i}
              label={d.destination}
              pct={100}
              count={d.count}
              t={t}
            />
          ))
        ) : (
          <div
            style={{
              textAlign: "center",
              color: t.textMuted,
              padding: "20px",
            }}
          >
            No navigation data yet
          </div>
        )}
      </Card>
    </div>
  );
};

// ─── ANALYTICS PAGE ──────────────────────────────────────────────────────────
const AnalyticsPage = ({ t }) => {
  const [analyticsDays, setAnalyticsDays] = useState(7);

  const [navigationTrend, setNavigationTrend] = useState([]);
  const [qrTrend, setQrTrend] = useState([]);
  const [popularDestinations, setPopularDestinations] = useState([]);
  const [trafficDistribution, setTrafficDistribution] = useState([]);
  const navMax = Math.max(...navigationTrend.map((x) => x.count), 1);
  const qrMax = Math.max(...qrTrend.map((x) => x.count), 1);

  const loadAnalytics = async (days) => {
    try {
      const [navData, qrData, popularData, trafficData] = await Promise.all([
        getNavigationTrend(days),
        getQrTrend(days),
        getPopularDestinations(days),
        getTrafficDistribution(days),
      ]);

      setNavigationTrend(navData);
      setQrTrend(qrData);
      setPopularDestinations(popularData);
      setTrafficDistribution(trafficData);
    } catch (err) {
      console.error("Analytics load failed", err);
    }
  };

  useEffect(() => {
    loadAnalytics(analyticsDays);
  }, [analyticsDays]);

  return (
    <div>
      <div
        style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap" }}
      >
        {[
          { label: "Today", value: 1 },
          { label: "7 days", value: 7 },
          { label: "30 days", value: 30 },
          { label: "90 days", value: 90 },
        ].map((r) => (
          <Btn
            key={r.value}
            variant={analyticsDays === r.value ? "primary" : "secondary"}
            size="sm"
            t={t}
            onClick={() => setAnalyticsDays(r.value)}
          >
            {r.label}
          </Btn>
        ))}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          marginBottom: 16,
        }}
        className="two-col"
      >
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 2,
            }}
          >
            Navigations Over Time
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 20 }}>
            {analyticsDays}-day view
          </div>
          <div
            style={{
              height: 140,
              display: "flex",
              alignItems: "flex-end",
              gap: 8,
            }}
          >
            {navigationTrend.map((item, i) => (
              <div
                key={i}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    width: "100%",
                    background: t.accentBg,
                    borderRadius: 6,
                    height: (item.count / navMax) * 120,
                    position: "relative",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      background: t.accent,
                      height: "100%",
                      borderRadius: 6,
                    }}
                  />
                </div>
                <span style={{ fontSize: 9, color: t.textMuted }}>
                  {new Date(item.label).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </div>
            ))}
          </div>
        </Card>
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 2,
            }}
          >
            QR Scans Over Time
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 20 }}>
            {analyticsDays}-day view
          </div>
          <div
            style={{
              height: 140,
              display: "flex",
              alignItems: "flex-end",
              gap: 8,
            }}
          >
            {qrTrend.map((item, i) => (
              <div
                key={i}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    width: "100%",
                    background: `rgba(34,197,94,0.1)`,
                    borderRadius: 6,
                    height: (item.count / qrMax) * 120,
                    position: "relative",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      background: "#22c55e",
                      height: "100%",
                      borderRadius: 6,
                    }}
                  />
                </div>
                <span style={{ fontSize: 9, color: t.textMuted }}>
                  {new Date(item.label).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div
        style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16 }}
        className="two-col"
      >
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 4,
            }}
          >
            Popular Destinations
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 20 }}>
            All time navigation count
          </div>
          {popularDestinations.map((d, i) => {
            const max = Math.max(...popularDestinations.map((d) => d.count), 1);

            // const navMax = Math.max(...navigationTrend.map((x) => x.count), 1);

            // const qrMax = Math.max(...qrTrend.map((x) => x.count), 1);

            return (
              <HBar
                key={i}
                label={d.destination}
                pct={(d.count / max) * 100}
                count={d.count}
                t={t}
              />
            );
          })}
        </Card>
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 4,
            }}
          >
            Traffic Distribution
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 16 }}>
            By campus zone
          </div>
          <DonutChart
            data={trafficDistribution.map((x) => ({
              zone: x.name,
              pct: x.percentage,
            }))}
            t={t}
          />
          <div
            style={{
              marginTop: 20,
              padding: "14px",
              background: t.bgInput,
              borderRadius: 10,
            }}
          >
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 4 }}>
              Future Integration
            </div>
            <div style={{ fontSize: 12, color: t.textSecondary }}>
              This section is reserved for Grafana + Prometheus integration.
              Live metrics will stream here.
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

// ─── EVENTS PAGE ─────────────────────────────────────────────────────────────
const EventsPage = ({
  t,
  onAddEvent,
  addToast,
  onDeleteRequest,
  onEditEvent,
  onViewRequest,
}) => {
  const [events, setEvents] = useState([]);
  // const [loadingEvents, setLoadingEvents] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  // const [eventRefreshKey, setEventRefreshKey] = useState(0);

  const loadEvents = async () => {
    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/events`);
      console.log(res)

      const data = await res.json();

      setEvents(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const filtered = events.filter(
    (e) =>
      (filter === "all" || e.status === filter) &&
      e.title.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <div
        style={{
          display: "flex",
          gap: 10,
          marginBottom: 20,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <Input
          t={t}
          placeholder="Search events…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          icon={<Icon name="search" size={14} color="currentColor" />}
          style={{ marginBottom: 0, flex: "1 1 160px", minWidth: 140 }}
        />
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          {["all", "live", "upcoming", "ended"].map((f) => (
            <Btn
              key={f}
              variant={filter === f ? "primary" : "secondary"}
              size="sm"
              t={t}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </Btn>
          ))}
        </div>
        <Btn t={t} icon="plus" onClick={onAddEvent}>
          Create Event
        </Btn>
      </div>
      <Card t={t} style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}
          >
            <thead>
              <tr style={{ borderBottom: `1px solid ${t.border}` }}>
                {[
                  "Event Name",
                  "Location",
                  "Date",
                  "Category",
                  "Status",
                  "Attendees",
                  "Actions",
                ].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: "left",
                      padding: "14px 18px",
                      fontSize: 11,
                      color: t.textMuted,
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      padding: 48,
                      textAlign: "center",
                      color: t.textMuted,
                    }}
                  >
                    <div style={{ fontSize: 32, marginBottom: 8 }}>📭</div>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>
                      No events found
                    </div>
                    <div style={{ fontSize: 12, marginTop: 4 }}>
                      Try adjusting your search or filters
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((ev, i) => (
                  <tr
                    key={ev.id}
                    style={{
                      borderBottom: `1px solid ${t.border}`,
                      transition: "background 0.15s",
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background = t.bgCardHover)
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background = "transparent")
                    }
                  >
                    <td
                      style={{
                        padding: "14px 18px",
                        fontWeight: 600,
                        color: t.text,
                      }}
                    >
                      {ev.title}
                    </td>
                    <td
                      style={{ padding: "14px 18px", color: t.textSecondary }}
                    >
                      {ev.location}
                    </td>
                    <td
                      style={{
                        padding: "14px 18px",
                        color: t.textSecondary,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {new Date(ev.start_time).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td
                      style={{ padding: "14px 18px", color: t.textSecondary }}
                    >
                      {ev.category}
                    </td>
                    <td style={{ padding: "14px 18px" }}>
                      <Badge status={ev.status} t={t} />
                    </td>
                    <td
                      style={{ padding: "14px 18px", color: t.textSecondary }}
                    >
                      {ev.attendees.toLocaleString()}
                    </td>
                    <td style={{ padding: "14px 18px" }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <Btn
                          variant="ghost"
                          size="sm"
                          t={t}
                          icon="eye"
                          onClick={() => onViewRequest(ev)}
                        />
                        <Btn
                          variant="ghost"
                          size="sm"
                          t={t}
                          icon="edit"
                          onClick={() => onEditEvent(ev)}
                        />
                        <Btn
                          variant="ghost"
                          size="sm"
                          t={t}
                          icon="trash"
                          style={{ color: t.error }}
                          onClick={() => onDeleteRequest(ev)}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 18px",
            borderTop: `1px solid ${t.border}`,
          }}
        >
          <span style={{ fontSize: 12, color: t.textMuted }}>
            {filtered.length} of {events.length} events
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            {[1, 2, 3].map((p) => (
              <button
                key={p}
                onClick={() => setPage(p)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  border: `1px solid ${p === page ? t.accent : t.border}`,
                  background: p === page ? t.accentBg : "transparent",
                  color: p === page ? t.accent : t.textMuted,
                  cursor: "pointer",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
};

// ─── CREATE EVENT MODAL ───────────────────────────────────────────────────────
const ViewEventModal = ({ open, event, onClose, t }) => {
  if (!open || !event) return null;

  return (
    <Modal open={open} onClose={onClose} title="Event Details" t={t}>
      <div style={{ display: "grid", gap: 16 }}>
        <div>
          <div
            style={{
              fontSize: 12,
              color: t.textMuted,
              marginBottom: 4,
            }}
          >
            Event Title
          </div>

          <div
            style={{
              color: t.text,
              fontWeight: 700,
              fontSize: 18,
            }}
          >
            {event.title}
          </div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              color: t.textMuted,
              marginBottom: 4,
            }}
          >
            Description
          </div>

          <div style={{ color: t.textSecondary }}>
            {event.description || "No description"}
          </div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              color: t.textMuted,
              marginBottom: 4,
            }}
          >
            Location
          </div>

          <div style={{ color: t.text }}>{event.location}</div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              color: t.textMuted,
              marginBottom: 4,
            }}
          >
            Category
          </div>

          <div style={{ color: t.text }}>{event.category}</div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              color: t.textMuted,
              marginBottom: 4,
            }}
          >
            Start Time
          </div>

          <div style={{ color: t.text }}>
            {new Date(event.start_time).toLocaleString()}
          </div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              color: t.textMuted,
              marginBottom: 4,
            }}
          >
            End Time
          </div>

          <div style={{ color: t.text }}>
            {new Date(event.end_time).toLocaleString()}
          </div>
        </div>

        <div>
          <div
            style={{
              fontSize: 12,
              color: t.textMuted,
              marginBottom: 4,
            }}
          >
            Attendees
          </div>

          <div style={{ color: t.text }}>{event.attendees}</div>
        </div>
      </div>

      <div
        style={{
          marginTop: 24,
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <Btn variant="secondary" t={t} onClick={onClose}>
          Close
        </Btn>
      </div>
    </Modal>
  );
};

const DeleteEventModal = ({ open, event, onClose, onConfirm, t }) => {
  if (!open || !event) return null;

  return (
    <Modal open={open} onClose={onClose} title="Delete Event" t={t}>
      <div
        style={{
          color: t.textSecondary,
          lineHeight: 1.6,
          marginBottom: 24,
        }}
      >
        Are you sure you want to delete
        <strong> "{event.title}"</strong>?
        <br />
        <br />
        This action cannot be undone.
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 10,
        }}
      >
        <Btn variant="secondary" t={t} onClick={onClose}>
          Cancel
        </Btn>

        <Btn variant="danger" icon="trash" t={t} onClick={onConfirm}>
          Delete Event
        </Btn>
      </div>
    </Modal>
  );
};

const CreateEventModal = ({
  open,
  onClose,
  t,
  onCreate,
  eventToEdit,
  locations,
}) => {
  const [form, setForm] = useState({
    title: "",
    desc: "",
    location: "",
    category: "Cultural",
    start: "",
    end: "",
  });
  const [dateError, setDateError] = useState("");

  useEffect(() => {
    if (eventToEdit) {
      setForm({
        title: eventToEdit.title || "",
        desc: eventToEdit.description || "",
        location: eventToEdit.location || "",
        category: eventToEdit.category || "Cultural",
        start: eventToEdit.start_time?.split("T")[0] || "",
        end: eventToEdit.end_time?.split("T")[0] || "",
      });
    }
  }, [eventToEdit]);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const handleSubmit = async () => {
    if (dateError) {
      return;
    }
    try {
      if (form.start && form.end && form.start > form.end) {
        alert("Start date cannot be after end date");
        return;
      }
      const url = eventToEdit
        ? `${process.env.REACT_APP_API_URL}/events/${eventToEdit.id}`
        : `${process.env.REACT_APP_API_URL}/events`;

      const method = eventToEdit ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: form.title,
          description: form.desc,
          location: form.location,
          category: form.category,
          start_time: form.start,
          end_time: form.end,
        }),
      });

      if (!response.ok) {
        throw new Error("Request failed");
      }

      if (onCreate) {
        onCreate();
      }

      onClose();
    } catch (err) {
      console.error(err);
      alert("Operation failed");
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Create Event" t={t}>
      <Input
        t={t}
        label="Event Title"
        placeholder="e.g. Annual Sports Day"
        value={form.title}
        onChange={set("title")}
      />
      <div style={{ marginBottom: 16 }}>
        <label
          style={{
            display: "block",
            fontSize: 12,
            color: t.textSecondary,
            marginBottom: 6,
            fontWeight: 500,
          }}
        >
          Description
        </label>
        <textarea
          value={form.desc}
          onChange={set("desc")}
          placeholder="Brief description of the event…"
          rows={3}
          style={{
            width: "100%",
            padding: "10px 14px",
            background: t.bgInput,
            border: `1px solid ${t.border}`,
            borderRadius: 10,
            color: t.text,
            fontSize: 13,
            outline: "none",
            resize: "vertical",
            boxSizing: "border-box",
            fontFamily: "inherit",
          }}
          onFocus={(e) => (e.target.style.borderColor = t.accent)}
          onBlur={(e) => (e.target.style.borderColor = t.border)}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: t.text,
          }}
        >
          Location
        </label>

        <select
          value={form.location}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              location: e.target.value,
            }))
          }
          style={{
            width: "100%",
            padding: "10px 14px",
            background: t.bgInput,
            border: `1px solid ${t.border}`,
            borderRadius: 10,
            color: t.text,
            fontSize: 13,
            outline: "none",
            boxSizing: "border-box",
          }}
        >
          <option value="">Select Location</option>

          {locations.map((location) => (
            <option
              key={location.name}
              value={location.name}
              style={{
                backgroundColor: "#1f2937",
                color: "#ffffff",
              }}
            >
              {location.name}
            </option>
          ))}
        </select>
      </div>
      <div style={{ marginBottom: 16 }}>
        <label
          style={{
            display: "block",
            fontSize: 12,
            color: t.textSecondary,
            marginBottom: 6,
            fontWeight: 500,
          }}
        >
          Category
        </label>
        <select
          value={form.category}
          onChange={set("category")}
          style={{
            width: "100%",
            padding: "10px 14px",
            background: t.bgInput,
            border: `1px solid ${t.border}`,
            borderRadius: 10,
            color: t.text,
            fontSize: 13,
            outline: "none",
            boxSizing: "border-box",
          }}
        >
          {["Cultural", "Academic", "Sports", "Tech", "Social"].map((c) => (
            <option
              key={c}
              value={c}
              style={{
                backgroundColor: "#1f2937",
                color: "#ffffff",
              }}
            >
              {c}
            </option>
          ))}
        </select>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Input
          t={t}
          label="Start Date"
          type="date"
          value={form.start}
          onChange={(e) => {
            const value = e.target.value;

            setForm((prev) => ({
              ...prev,
              start: value,
            }));

            if (form.end && value > form.end) {
              setDateError("Start date cannot be after end date");
            } else {
              setDateError("");
            }
          }}
        />
        <Input
          t={t}
          label="End Date"
          type="date"
          value={form.end}
          min={form.start}
          onChange={(e) => {
            const value = e.target.value;

            setForm((prev) => ({
              ...prev,
              end: value,
            }));

            if (form.start && value < form.start) {
              setDateError("End date cannot be before start date");
            } else {
              setDateError("");
            }
          }}
        />
        {dateError && (
          <div
            style={{
              color: "#ef4444",
              fontSize: 12,
              marginTop: 4,
              fontWeight: 500,
            }}
          >
            {dateError}
          </div>
        )}
      </div>
      <div style={{ marginBottom: 20 }}>
        <label
          style={{
            display: "block",
            fontSize: 12,
            color: t.textSecondary,
            marginBottom: 6,
            fontWeight: 500,
          }}
        >
          Event Banner
        </label>
        <div
          style={{
            border: `2px dashed ${t.border}`,
            borderRadius: 10,
            padding: 24,
            textAlign: "center",
            cursor: "pointer",
            background: t.bgInput,
            transition: "border-color 0.2s",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.borderColor = t.accent)}
          onMouseLeave={(e) => (e.currentTarget.style.borderColor = t.border)}
        >
          <Icon name="upload" size={22} color={t.textMuted} />
          <div style={{ fontSize: 13, color: t.textMuted, marginTop: 8 }}>
            Drop an image or{" "}
            <span style={{ color: t.accent, fontWeight: 600 }}>browse</span>
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginTop: 4 }}>
            PNG, JPG up to 5MB
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <Btn variant="secondary" t={t} onClick={onClose}>
          Cancel
        </Btn>
        <Btn t={t} icon="check" onClick={handleSubmit}>
          {eventToEdit ? "Update Event" : "Create Event"}
        </Btn>
      </div>
    </Modal>
  );
};

// ─── QR PAGE ─────────────────────────────────────────────────────────────────
const QRPage = ({ t, addToast, locations }) => {
  const [qrCodes, setQrCodes] = useState([]);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState("");

  const loadQRCodes = async () => {
    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/qr`);
      const data = await res.json();

      const formatted = data.map((qr) => ({
        id: qr.id,
        location: qr.location_name,
        status: qr.status,
        generated: qr.created_at,
        scans: qr.total_scans,
      }));

      setQrCodes(formatted);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadQRCodes();
  }, []);

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ fontSize: 13, color: t.textMuted }}>
          {qrCodes.filter((q) => q.status === "active").length} of{" "}
          {qrCodes.length} QR codes active
        </div>
        <Btn t={t} icon="plus" onClick={() => setShowGenerateModal(true)}>
          Generate QR Code
        </Btn>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: 16,
        }}
      >
        {qrCodes.map((qr) => (
          <Card key={qr.id} t={t} hover>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  background: t.bgInput,
                  borderRadius: 10,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="qr" size={26} color={t.accent} />
              </div>
              <Badge status={qr.status} t={t} />
            </div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: t.text,
                marginBottom: 4,
              }}
            >
              {qr.location}
            </div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 6 }}>
              Generated{" "}
              {new Date(qr.generated).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginBottom: 16,
              }}
            >
              <span style={{ fontSize: 11, color: t.textMuted }}>
                Total scans:
              </span>
              <span style={{ fontSize: 13, color: t.text, fontWeight: 700 }}>
                {qr.scans}
              </span>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn
                variant="secondary"
                size="sm"
                t={t}
                icon="download"
                style={{ flex: 1, justifyContent: "center" }}
                onClick={async () => {
                  try {
                    const response = await fetch(
                      `${process.env.REACT_APP_API_URL}/qr/${encodeURIComponent(qr.location)}`,
                    );

                    if (!response.ok) {
                      throw new Error("Failed to download QR");
                    }

                    const blob = await response.blob();

                    const url = window.URL.createObjectURL(blob);

                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `${qr.location}.png`;

                    document.body.appendChild(link);
                    link.click();
                    link.remove();

                    window.URL.revokeObjectURL(url);

                    addToast("QR downloaded", "success");
                  } catch (err) {
                    console.error(err);
                    addToast("Failed to download QR", "error");
                  }
                }}
              >
                Download
              </Btn>
              <Btn
                variant="ghost"
                size="sm"
                t={t}
                icon="refresh"
                onClick={async () => {
                  try {
                    const response = await fetch(
                      `${process.env.REACT_APP_API_URL}/qr/${qr.id}/regenerate`,
                      {
                        method: "PUT",
                      },
                    );

                    if (!response.ok) {
                      throw new Error("Failed to regenerate");
                    }

                    await loadQRCodes();

                    addToast("QR regenerated", "success");
                  } catch (err) {
                    console.error(err);
                    addToast("Failed to regenerate QR", "error");
                  }
                }}
              >
                <Btn
                  variant="ghost"
                  size="sm"
                  t={t}
                  icon="trash"
                  onClick={async () => {
                    try {
                      const response = await fetch(
                        `${process.env.REACT_APP_API_URL}/qr/${qr.id}`,
                        {
                          method: "DELETE",
                        },
                      );

                      if (!response.ok) {
                        throw new Error("Delete failed");
                      }

                      await loadQRCodes();

                      addToast("QR deleted", "success");
                    } catch (err) {
                      console.error(err);
                      addToast("Failed to delete QR", "error");
                    }
                  }}
                >
                  Delete
                </Btn>
                Regen
              </Btn>
            </div>
          </Card>
        ))}
      </div>
      {showGenerateModal && (
        <Modal
          open={showGenerateModal}
          onClose={() => {
            setShowGenerateModal(false);
            setSelectedLocation("");
          }}
          title="Generate QR Code"
          t={t}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div style={{ marginBottom: 16 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 12,
                  color: t.textSecondary,
                  marginBottom: 6,
                  fontWeight: 500,
                }}
              >
                Location
              </label>

              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  background: t.bgInput,
                  border: `1px solid ${t.border}`,
                  borderRadius: 10,
                  color: t.text,
                  fontSize: 13,
                  outline: "none",
                  boxSizing: "border-box",
                }}
              >
                <option value="">Select Location</option>

                {locations.map((location) => (
                  <option
                    key={location.name}
                    value={location.name}
                    style={{
                      backgroundColor: "#1f2937",
                      color: "#ffffff",
                    }}
                  >
                    {location.name}
                  </option>
                ))}
              </select>
            </div>

            <Btn
              t={t}
              onClick={async () => {
                try {
                  const response = await fetch(
                    `${process.env.REACT_APP_API_URL}/qr`,
                    {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        location_name: selectedLocation,
                        location_id: selectedLocation,
                      }),
                    },
                  );

                  if (!response.ok) {
                    throw new Error("Create failed");
                  }

                  await loadQRCodes();

                  setShowGenerateModal(false);
                  setSelectedLocation("");

                  addToast("QR generated successfully", "success");
                } catch (err) {
                  console.error(err);
                  addToast("Failed to generate QR", "error");
                }
              }}
            >
              Generate
            </Btn>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ─── MONITORING PAGE ──────────────────────────────────────────────────────────
const MonitoringPage = ({ t }) => {
  const m = MOCK.monitoring;
  const MetricCard = ({ label, value, sub, color, icon }) => (
    <Card t={t}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: 16,
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            background: `${color}20`,
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} size={18} color={color} />
        </div>
        <div
          style={{
            fontSize: 10,
            color: t.textMuted,
            background: t.bgInput,
            borderRadius: 6,
            padding: "3px 8px",
          }}
        >
          Live
        </div>
      </div>
      <div
        style={{
          fontSize: 11,
          color: t.textMuted,
          marginBottom: 4,
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          fontWeight: 500,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 24,
          fontWeight: 800,
          color,
          letterSpacing: "-0.02em",
        }}
      >
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: 11, color: t.textMuted, marginTop: 4 }}>
          {sub}
        </div>
      )}
    </Card>
  );
  return (
    <div>
      <div
        style={{
          background: t.warningBg,
          border: `1px solid ${t.warning}30`,
          borderRadius: 12,
          padding: "14px 18px",
          marginBottom: 24,
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
        }}
      >
        <div style={{ flexShrink: 0, marginTop: 2 }}>
          <Icon name="signal" size={15} color={t.warning} />
        </div>
        <div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.warning,
              marginBottom: 3,
            }}
          >
            Grafana + Prometheus Integration Pending
          </div>
          <div style={{ fontSize: 12, color: t.textMuted }}>
            This page is reserved for live system telemetry. Placeholders shown
            below.
          </div>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <MetricCard
          label="API Health"
          value={m.api.status === "healthy" ? "Healthy" : "Degraded"}
          sub={`Uptime ${m.api.uptime}`}
          color={t.success}
          icon="signal"
        />
        <MetricCard
          label="Active Sessions"
          value={m.sessions.active}
          sub={`Peak today: ${m.sessions.peak}`}
          color={t.accent}
          icon="users"
        />
        <MetricCard
          label="Avg Response Time"
          value={m.api.latency}
          sub={`p95: ${m.monitoring?.p95 || "112ms"}`}
          color="#a855f7"
          icon="cpu"
        />
        <MetricCard
          label="Nav Requests"
          value={m.navRequests.total.toLocaleString()}
          sub={`Error rate: ${m.navRequests.errorRate}`}
          color={t.warning}
          icon="navigate"
        />
      </div>
      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}
        className="two-col"
      >
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 4,
            }}
          >
            Response Time Distribution
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 20 }}>
            Percentile breakdown (placeholder)
          </div>
          {[
            { label: "p50 (median)", val: 38, max: 204, color: t.success },
            { label: "p95", val: 112, max: 204, color: t.warning },
            { label: "p99", val: 204, max: 204, color: t.error },
          ].map((r) => (
            <div key={r.label} style={{ marginBottom: 14 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 5,
                }}
              >
                <span style={{ fontSize: 12, color: t.textSecondary }}>
                  {r.label}
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, color: r.color }}>
                  {r.val}ms
                </span>
              </div>
              <div
                style={{
                  background: t.border,
                  borderRadius: 99,
                  height: 6,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${(r.val / r.max) * 100}%`,
                    background: r.color,
                    height: "100%",
                    borderRadius: 99,
                    transition: "width 0.8s ease",
                  }}
                />
              </div>
            </div>
          ))}
        </Card>
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 4,
            }}
          >
            Error Rate Over Time
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 20 }}>
            Last 12 hours (placeholder chart)
          </div>
          <div
            style={{
              height: 100,
              display: "flex",
              alignItems: "flex-end",
              gap: 6,
            }}
          >
            {[0.1, 0.0, 0.2, 0.1, 0.3, 0.0, 0.1, 0.2, 0.1, 0.0, 0.1, 0.1].map(
              (v, i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 3,
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      background: `${t.error}20`,
                      borderRadius: 3,
                      height: Math.max(4, v * 120),
                      position: "relative",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        right: 0,
                        background: t.error,
                        height: "100%",
                        borderRadius: 3,
                      }}
                    />
                  </div>
                </div>
              ),
            )}
          </div>
          <div
            style={{
              marginTop: 16,
              padding: 14,
              background: t.bgInput,
              borderRadius: 10,
            }}
          >
            <div style={{ fontSize: 11, color: t.textMuted }}>
              Reserved for Prometheus metrics scraping. Connect your Prometheus
              endpoint to stream live error data.
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

// ─── ACTIVITY PAGE ────────────────────────────────────────────────────────────
const ActivityPage = ({ t }) => {
  const [activities, setActivities] = useState([]);

  const loadActivities = async () => {
    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/activity`);

      const data = await res.json();

      setActivities(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadActivities();
  }, []);
  const iconMap = {
    EVENT_CREATED: "events",
    EVENT_UPDATED: "events",
    EVENT_DELETED: "events",

    QR_GENERATED: "qr",
    QR_REGENERATED: "refresh",
    QR_DELETED: "trash",
  };

  const colorMap = {
    EVENT_CREATED: "#a855f7",
    EVENT_UPDATED: "#a855f7",
    EVENT_DELETED: "#ef4444",

    QR_GENERATED: "#22c55e",
    QR_REGENERATED: "#f59e0b",
    QR_DELETED: "#ef4444",
  };
  const qrCount = activities.filter((a) =>
    a.action_type.startsWith("QR_"),
  ).length;

  const eventCount = activities.filter((a) =>
    a.action_type.startsWith("EVENT_"),
  ).length;

  const totalActivities = activities.length;

  const latestActivity =
    activities.length > 0
      ? new Date(activities[0].created_at).toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
        })
      : "No activity";
  return (
    <div
      style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 16 }}
      className="two-col"
    >
      <Card t={t} style={{ padding: 0 }}>
        <div
          style={{
            padding: "18px 20px",
            borderBottom: `1px solid ${t.border}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>
              System Activity Feed
            </div>
            <div style={{ fontSize: 11, color: t.textMuted }}>
              Real-time administrative activity log
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: t.successBg,
              borderRadius: 99,
              padding: "5px 12px",
            }}
          >
            <div
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: t.success,
                animation: "pulse 1.5s infinite",
              }}
            />
            <span style={{ fontSize: 11, color: t.success, fontWeight: 600 }}>
              Live
            </span>
          </div>
        </div>
        <div>
          {activities.map((item, i) => (
            <div
              key={item.id}
              style={{
                display: "flex",
                gap: 14,
                padding: "16px 20px",
                borderBottom:
                  i < activities.length - 1 ? `1px solid ${t.border}` : "none",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = t.bgCardHover)
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: `${colorMap[item.action_type]}15`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Icon
                  name={iconMap[item.action_type] || "activity"}
                  size={14}
                  color={colorMap[item.action_type] || t.accent}
                />
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    marginBottom: 3,
                  }}
                >
                  <span
                    style={{ fontSize: 13, fontWeight: 600, color: t.text }}
                  >
                    {item.action_type.replaceAll("_", " ")}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: t.textMuted,
                      whiteSpace: "nowrap",
                      marginLeft: 8,
                    }}
                  >
                    {new Date(item.created_at).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: t.textSecondary }}>
                  {item.description}
                </div>
                <div style={{ fontSize: 11, color: t.textMuted, marginTop: 2 }}>
                  by {item.user_name || "System"}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 16,
            }}
          >
            Activity Breakdown
          </div>
          {[
            {
              type: "qr",
              label: "QR Actions",
              count: qrCount,
              color: "#22c55e",
            },
            {
              type: "event",
              label: "Event Actions",
              count: eventCount,
              color: "#a855f7",
            },
          ].map((s) => (
            <div
              key={s.type}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: `${s.color}15`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name={iconMap[s.type]} size={13} color={s.color} />
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 4,
                  }}
                >
                  <span
                    style={{ fontSize: 12, color: t.text, fontWeight: 500 }}
                  >
                    {s.label}
                  </span>
                  <span
                    style={{ fontSize: 12, fontWeight: 700, color: s.color }}
                  >
                    {s.count}
                  </span>
                </div>
                <div
                  style={{
                    background: t.border,
                    borderRadius: 99,
                    height: 4,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${
                        totalActivities === 0
                          ? 0
                          : (s.count / totalActivities) * 100
                      }%`,
                      background: s.color,
                      height: "100%",
                      borderRadius: 99,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </Card>
        <Card t={t}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: t.text,
              marginBottom: 16,
            }}
          >
            System Summary
          </div>

          {[
            {
              label: "Total Activities",
              value: totalActivities,
            },
            {
              label: "QR Activities",
              value: qrCount,
            },
            {
              label: "Event Activities",
              value: eventCount,
            },
            {
              label: "Latest Activity",
              value: latestActivity,
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "10px 0",
                borderBottom: `1px solid ${t.border}`,
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  color: t.textSecondary,
                }}
              >
                {item.label}
              </span>

              <span
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: t.text,
                }}
              >
                {item.value}
              </span>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
};

// ─── SIDEBAR ──────────────────────────────────────────────────────────────────
const NAV = [
  { id: "overview", label: "Overview", icon: "dashboard" },
  { id: "analytics", label: "Analytics", icon: "analytics" },
  { id: "events", label: "Events", icon: "events", badge: "5" },
  { id: "qr", label: "QR Codes", icon: "qr" },
  { id: "monitoring", label: "Monitoring", icon: "monitor" },
  { id: "activity", label: "System Activity", icon: "activity" },
];

const PAGE_TITLES = {
  overview: "Dashboard Overview",
  analytics: "Analytics",
  events: "Event Management",
  qr: "QR Code Management",
  monitoring: "System Monitoring",
  activity: "System Activity",
};

// ─── ROOT APP ─────────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const [mode, setMode] = useState("dark");
  const [page, setPage] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);
  const [deleteEvent, setDeleteEvent] = useState(null);
  const [viewEvent, setViewEvent] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [eventRefreshKey, setEventRefreshKey] = useState(0);

  const routerNavigate = useNavigate();
  const { user, isLoading, adminLogin } = useAuth();

  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminError, setAdminError] = useState(null);
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  const [locations, setLocations] = useState([]);

  const loadLocations = async () => {
    try {
      const res = await fetch(
        `${process.env.REACT_APP_API_URL}/locations/routing-points`,
        {
          credentials: "include",
        },
      );

      if (!res.ok) {
        throw new Error("Failed to load locations");
      }

      const data = await res.json();

      setLocations(data.points || []);
    } catch (err) {
      console.error(err);
    }
  };

  const t = themes[mode];
  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      // stay on this page and show admin login form
      return;
    }

    if (user.role !== "admin") {
      routerNavigate("/dashboard");
    }
  }, [user, isLoading, routerNavigate]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAdminError(null);
    setAdminSubmitting(true);
    try {
      await adminLogin({ email: adminEmail, password: adminPassword });
    } catch (err) {
      setAdminError(err?.response?.data?.detail || err.message || "Login failed");
    } finally {
      setAdminSubmitting(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 1400);

    loadLocations();

    return () => clearTimeout(timer);
  }, []);

  const addToast = (message, type = "success") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(
      () => setToasts((prev) => prev.filter((t) => t.id !== id)),
      3500,
    );
  };

  const navigate = (p) => {
    setPage(p);
    setSidebarOpen(false);
  };

  const sidebarWidth = 220;
  const topbarH = 60;

  const SIDEBAR = (
    <div
      style={{
        width: sidebarWidth,
        background: t.bgSidebar,
        borderRight: `1px solid ${t.border}`,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        padding: "0 12px",
        overflowY: "auto",
      }}
    >
      <div
        style={{
          padding: "20px 4px 16px",
          borderBottom: `1px solid ${t.border}`,
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: t.accentBg,
              border: `1px solid ${t.accent}30`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="location" size={16} color={t.accent} />
          </div>
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: t.text,
                letterSpacing: "-0.02em",
              }}
            >
              CampusNav
            </div>
            <div style={{ fontSize: 10, color: t.textMuted, fontWeight: 500 }}>
              Admin Console
            </div>
          </div>
        </div>
      </div>
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 10,
            color: t.textMuted,
            fontWeight: 600,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            padding: "8px 12px 6px",
            marginBottom: 2,
          }}
        >
          Main
        </div>
        {NAV.slice(0, 3).map((n) => (
          <NavItem
            key={n.id}
            {...n}
            active={page === n.id}
            onClick={() => navigate(n.id)}
            t={t}
          />
        ))}
        <div
          style={{
            fontSize: 10,
            color: t.textMuted,
            fontWeight: 600,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            padding: "16px 12px 6px",
            marginBottom: 2,
          }}
        >
          Manage
        </div>
        {NAV.slice(3, 5).map((n) => (
          <NavItem
            key={n.id}
            {...n}
            active={page === n.id}
            onClick={() => navigate(n.id)}
            t={t}
          />
        ))}
        <div
          style={{
            fontSize: 10,
            color: t.textMuted,
            fontWeight: 600,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            padding: "16px 12px 6px",
            marginBottom: 2,
          }}
        >
          Logs
        </div>
        {NAV.slice(5).map((n) => (
          <NavItem
            key={n.id}
            {...n}
            active={page === n.id}
            onClick={() => navigate(n.id)}
            t={t}
          />
        ))}
      </div>
      <div style={{ padding: "16px 4px", borderTop: `1px solid ${t.border}` }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 10px",
            borderRadius: 10,
            background: t.bgInput,
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 99,
              background: t.accent,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              color: "#fff",
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            AA
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: t.text,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              Askari
            </div>
            <div style={{ fontSize: 10, color: t.textMuted }}>
              Administrator
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Inter', -apple-system, sans-serif; }
        input, select, textarea, button { font-family: inherit; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: ${t.scrollbar}; border-radius: 99px; }
        @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
        @keyframes slideIn { from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: translateX(0); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
        @media (max-width: 768px) {
          .sidebar-desktop { display: none !important; }
          .main-content { padding: 12px !important; }
          .two-col { grid-template-columns: 1fr !important; }
          .quick-add-label { display: none !important; }
          .topbar-subtitle { display: none !important; }
          /* Collapse all 2-col grids to 1 col on mobile */
          [style*="grid-template-columns: 1fr 1fr"],
          [style*="grid-template-columns: 1.5fr 1fr"],
          [style*="grid-template-columns: 1fr 340px"] {
            grid-template-columns: 1fr !important;
          }
        }
        @media (min-width: 769px) {
          .mobile-nav { display: none !important; }
          .mobile-overlay { display: none !important; }
        }
      `}</style>

      <div
        style={{
          display: "flex",
          height: "100vh",
          background: t.bg,
          color: t.text,
          fontFamily: "Inter, sans-serif",
          overflow: "hidden",
        }}
      >
        {/* Desktop Sidebar */}
        <div
          className="sidebar-desktop"
          style={{ width: sidebarWidth, flexShrink: 0 }}
        >
          {SIDEBAR}
        </div>

        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="mobile-overlay"
            onClick={() => setSidebarOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.5)",
              zIndex: 50,
              backdropFilter: "blur(2px)",
            }}
          />
        )}
        {sidebarOpen && (
          <div
            style={{
              position: "fixed",
              left: 0,
              top: 0,
              bottom: 0,
              width: sidebarWidth + 8,
              zIndex: 60,
              boxShadow: "4px 0 24px rgba(0,0,0,0.3)",
            }}
          >
            {SIDEBAR}
          </div>
        )}

        {/* Main */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Topbar */}
          <div
            style={{
              flexShrink: 0,
              minHeight: topbarH,
              borderBottom: `1px solid ${t.border}`,
              background: t.bgSidebar,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 16px",
              gap: 8,
            }}
          >
            {/* Left: hamburger + title */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                minWidth: 0,
                flex: 1,
              }}
            >
              <button
                className="mobile-nav"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                style={{
                  background: t.bgInput,
                  border: `1px solid ${t.border}`,
                  borderRadius: 8,
                  width: 34,
                  height: 34,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Icon name="menu" size={15} color={t.textSecondary} />
              </button>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: t.text,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {PAGE_TITLES[page]}
                </div>
                <div
                  className="topbar-subtitle"
                  style={{
                    fontSize: 10,
                    color: t.textMuted,
                    whiteSpace: "nowrap",
                  }}
                >
                  Christ University · Kengeri Campus
                </div>
              </div>
            </div>
            {/* Right: actions */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexShrink: 0,
              }}
            >
              <div style={{ position: "relative" }}>
                <button
                  onClick={() => addToast("No new notifications", "info")}
                  style={{
                    background: t.bgInput,
                    border: `1px solid ${t.border}`,
                    borderRadius: 8,
                    width: 34,
                    height: 34,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="bell" size={14} color={t.textSecondary} />
                </button>
                <div
                  style={{
                    position: "absolute",
                    top: 6,
                    right: 6,
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: t.accent,
                    border: `2px solid ${t.bgSidebar}`,
                  }}
                />
              </div>
              <button
                onClick={() =>
                  setMode((m) => (m === "dark" ? "light" : "dark"))
                }
                style={{
                  background: t.bgInput,
                  border: `1px solid ${t.border}`,
                  borderRadius: 8,
                  width: 34,
                  height: 34,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon
                  name={mode === "dark" ? "sun" : "moon"}
                  size={14}
                  color={t.textSecondary}
                />
              </button>
              {/* Icon-only on mobile, full button on desktop */}
              <button
                onClick={() => addToast("Quick action triggered!", "success")}
                style={{
                  background: t.accent,
                  border: "none",
                  borderRadius: 8,
                  height: 34,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "0 12px",
                  color: "#fff",
                  fontWeight: 600,
                  fontSize: 13,
                  fontFamily: "inherit",
                }}
              >
                <Icon name="plus" size={14} color="#fff" />
                <span className="quick-add-label">Quick Add</span>
              </button>
            </div>
          </div>

          {/* Page content */}
          <div
            className="main-content"
            style={{ flex: 1, overflowY: "auto", padding: 24 }}
          >
            {page === "overview" && <OverviewPage t={t} loading={loading} />}
            {page === "analytics" && <AnalyticsPage t={t} />}
            {page === "events" && (
              <EventsPage
                key={eventRefreshKey}
                t={t}
                addToast={addToast}
                onAddEvent={() => {
                  setEditingEvent(null);
                  setShowEventModal(true);
                }}
                onEditEvent={(event) => {
                  setEditingEvent(event);
                  setShowEventModal(true);
                }}
                onDeleteRequest={setDeleteEvent}
                onViewRequest={setViewEvent}
              />
            )}
            {page === "qr" && (
              <QRPage t={t} addToast={addToast} locations={locations} />
            )}
            {page === "monitoring" && <MonitoringPage t={t} />}
            {page === "activity" && <ActivityPage t={t} />}
          </div>

          {/* Mobile bottom nav */}
          <div
            className="mobile-nav"
            style={{
              borderTop: `1px solid ${t.border}`,
              background: t.bgSidebar,
              display: "flex",
              padding: "8px 0",
            }}
          >
            {NAV.slice(0, 5).map((n) => (
              <button
                key={n.id}
                onClick={() => navigate(n.id)}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 3,
                  padding: "6px 4px",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <Icon
                  name={n.icon}
                  size={18}
                  color={page === n.id ? t.accent : t.textMuted}
                />
                <span
                  style={{
                    fontSize: 9,
                    color: page === n.id ? t.accent : t.textMuted,
                    fontWeight: page === n.id ? 700 : 500,
                  }}
                >
                  {n.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <CreateEventModal
        open={showEventModal}
        eventToEdit={editingEvent}
        locations={locations}
        onCreate={() => {
          addToast(
            editingEvent
              ? "Event updated successfully!"
              : "Event created successfully!",
            "success",
          );

          setEditingEvent(null);

          setEventRefreshKey((k) => k + 1);
        }}
        onClose={() => {
          setShowEventModal(false);
          setEditingEvent(null);
        }}
        t={t}
      />
      <DeleteEventModal
        open={!!deleteEvent}
        event={deleteEvent}
        t={t}
        onClose={() => setDeleteEvent(null)}
        onConfirm={async () => {
          try {
            const res = await fetch(
              `${process.env.REACT_APP_API_URL}/${deleteEvent.id}`,
              {
                method: "DELETE",
              },
            );

            if (!res.ok) {
              throw new Error("Delete failed");
            }

            setEventRefreshKey((k) => k + 1);

            addToast("Event deleted successfully", "success");

            setDeleteEvent(null);
          } catch (err) {
            console.error(err);

            addToast("Failed to delete event", "error");
          }
        }}
      />

      <ViewEventModal
        open={!!viewEvent}
        event={viewEvent}
        t={t}
        onClose={() => setViewEvent(null)}
      />
      <Toast toasts={toasts} t={t} />
    </>
  );
}
