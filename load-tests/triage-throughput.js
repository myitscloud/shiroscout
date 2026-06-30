import { check, sleep } from "k6";
import http from "k6/http";

// k6 load test for ShiroScout triage event processing throughput
// Simulates concurrent triage analysis requests against the dev server
// Run with: k6 run load-tests/triage-throughput.js

export const options = {
  stages: [
    { duration: "5s", target: 5 },   // Ramp up to 5 VUs
    { duration: "20s", target: 20 }, // Ramp to 20 VUs
    { duration: "10s", target: 10 }, // Step down
    { duration: "5s", target: 0 },   // Ramp down
  ],
  thresholds: {
    http_req_duration: ["p(95)<8000"], // 95% within 8s
    http_req_failed: ["rate<0.05"],    // <5% failure rate
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:1420";

export default function () {
  // Simulate triage page / dashboard load (Tauri app in dev mode)
  const res = http.get(`${BASE_URL}/`);

  check(res, {
    "status is 200": (r) => r.status === 200,
    "page responds in < 5s": (r) => r.timings.duration < 5000,
  });

  // Simulate thinking/idle between triage events
  sleep(Math.random() * 2 + 1);
}