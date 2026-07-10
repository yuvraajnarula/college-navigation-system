import React from "react";
import ReactDOM from "react-dom/client";
import * as api from "./api";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import "./index.css";
import mapboxgl from 'mapbox-gl';

window.api = api;
console.log(
  "%c✔ API Loaded in Browser Console",
  "color: lime; font-size: 16px",
);

mapboxgl.accessToken = process.env.REACT_APP_MAPBOX_TOKEN;
console.log(process.env.REACT_APP_MAPBOX_TOKEN);
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>,
);
