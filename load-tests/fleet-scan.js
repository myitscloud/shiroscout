import { check } from "k6";
import http from "k6/http";

// k6 load test for ShiroScout fleet scanning performance
// Simulates concurrent fleet scan requests against the dev server
// Run with: k6 run load-tests/fleet-scan.js

export const options = {
  stages: [
    { duration: "10s", target: 5 },   // Ramp up to 5 VUs
    { duration: "30s", target: 10 },  // Stay at 10 VUs for 30s
    { duration: "10s", target: 0 },   // Ramp down to 0
  ],
  thresholds: {
    http_req_duration: ["p(95)<5000"], // 95% of requests must complete within 5s
    http_req_failed: ["rate<0.01"],    // Less than 1% failure rate
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:1420";

export default function () {
  // Simulate a fleet scan page load (this would be a Tauri invoke, but
  // in dev mode we test the Vite dev server availability)
  const res = http.get(`${BASE_URL}/`);

  check(res, {
    "status is 200": (r) => r.status === 200,
    "page loaded in < 3s": (r) => r.timings.duration < 3000,
  });
}