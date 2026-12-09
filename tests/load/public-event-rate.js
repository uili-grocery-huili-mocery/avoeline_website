// k6: realistic arrival rate on the public event page (people arriving, not 300 bots in a
// tight loop). RATE (req/s, default 10) for DURATION (default 60s). Local / staging only.
import http from "k6/http";
import { check } from "k6";

const BASE = __ENV.BASE_URL || "http://127.0.0.1:3000";
const EVENT_ID = __ENV.EVENT_ID;
const RATE = Number(__ENV.RATE || 10);

export const options = {
  scenarios: {
    arrivals: {
      executor: "constant-arrival-rate",
      rate: RATE,
      timeUnit: "1s",
      duration: __ENV.DURATION || "60s",
      preAllocatedVUs: Math.max(20, RATE * 3),
      maxVUs: Math.max(100, RATE * 10),
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<1500"],
  },
};

export default function publicEventVisit() {
  const res = http.get(`${BASE}/events/${EVENT_ID}`);
  check(res, { "status 200": (r) => r.status === 200 });
}
