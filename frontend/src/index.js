import React from "react";
import ReactDOM from "react-dom/client";
import * as api from "./api";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import "./index.css";

window.api = api;
console.log(
  "%c✔ API Loaded in Browser Console",
  "color: lime; font-size: 16px",
);

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>,
);
