import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

/**
 * SEAQIL Enterprise Load Test Suite (k6)
 *
 * Profiles (env PROFILE):
 *   - ramp      : Ramp-up test (100 -> 500 -> 1000 VUs)
 *   - sustained : Sustained load test (500 VUs steady)
 *   - spike     : Spike test (100 -> 2000 VUs sharp burst)
 *   - stress    : Stress test (ramp up to 3000 VUs)
 *   - recovery  : Stress + drop back to 100 VUs to verify recovery
 *
 * Usage:
 *   k6 run -e BASE_URL=http://127.0.0.1:8000 -e PROFILE=ramp infrastructure/k6/seaqil-load-test.js
 *   k6 run -e BASE_URL=http://staging.seaqil.local -e VUS=3000 -e PROFILE=stress infrastructure/k6/seaqil-load-test.js
 */

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000';
const PROFILE = __ENV.PROFILE || 'ramp';
const TARGET_VUS = parseInt(__ENV.VUS || '100', 10);

const loginTrend = new Trend('seaqil_login_ms');
const dashboardTrend = new Trend('seaqil_dashboard_ms');
const autosaveTrend = new Trend('seaqil_autosave_ms');
const aiTrend = new Trend('seaqil_ai_ms');
const businessErrorRate = new Rate('seaqil_business_errors');
const completedFlows = new Counter('seaqil_completed_flows');

const SCENARIOS = {
  ramp: {
    stages: [
      { duration: '1m', target: Math.min(100, TARGET_VUS) },
      { duration: '2m', target: Math.min(500, Math.max(TARGET_VUS, 100)) },
      { duration: '2m', target: TARGET_VUS },
      { duration: '1m', target: 0 },
    ],
  },
  sustained: {
    stages: [
      { duration: '1m', target: TARGET_VUS },
      { duration: '5m', target: TARGET_VUS },
      { duration: '1m', target: 0 },
    ],
  },
  spike: {
    stages: [
      { duration: '30s', target: 100 },
      { duration: '30s', target: Math.max(TARGET_VUS, 2000) },
      { duration: '1m', target: Math.max(TARGET_VUS, 2000) },
      { duration: '30s', target: 100 },
      { duration: '30s', target: 0 },
    ],
  },
  stress: {
    stages: [
      { duration: '1m', target: 500 },
      { duration: '2m', target: 1000 },
      { duration: '2m', target: 2000 },
      { duration: '2m', target: 3000 },
      { duration: '1m', target: 0 },
    ],
  },
  recovery: {
    stages: [
      { duration: '1m', target: 500 },
      { duration: '2m', target: 2000 },
      { duration: '2m', target: 100 },
      { duration: '1m', target: 0 },
    ],
  },
};

export const options = {
  stages: (SCENARIOS[PROFILE] || SCENARIOS.ramp).stages,
  thresholds: {
    http_req_duration: ['p(95)<2000', 'p(99)<4000'],
    http_req_failed: ['rate<0.01'],
    seaqil_autosave_ms: ['p(95)<1500'],
    seaqil_business_errors: ['rate<0.01'],
  },
};

const ACCOUNTS = [
  { email: 'asesi@seaqil.org', password: 'Seaqil@2026!User', role: 'ASESI' },
  { email: 'asesor@seaqil.org', password: 'Seaqil@2026!Asesor', role: 'ASESOR' },
  { email: 'admin@seaqil.org', password: 'Seaqil@2026!Admin', role: 'ADMIN' },
];

export default function () {
  const account = ACCOUNTS[__VU % ACCOUNTS.length];
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };

  let authHeaders = headers;

  group('01. Authentication', () => {
    const res = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ login: account.email, password: account.password }),
      { headers }
    );
    loginTrend.add(res.timings.duration);
    const ok = check(res, {
      'login status 200': (r) => r.status === 200,
    });
    if (!ok) {
      businessErrorRate.add(1);
      return;
    }
    businessErrorRate.add(0);
    const body = res.json();
    if (body && body.data && body.data.token) {
      authHeaders = { ...headers, Authorization: `Bearer ${body.data.token}` };
    }
  });

  group('02. Role Dashboard & Notifications', () => {
    const endpoint =
      account.role === 'ADMIN'
        ? '/api/v1/dashboard/admin'
        : account.role === 'ASESOR'
          ? '/api/v1/dashboard/asesor'
          : '/api/v1/dashboard/asesi';
    const res = http.get(`${BASE_URL}${endpoint}`, { headers: authHeaders });
    dashboardTrend.add(res.timings.duration);
    check(res, { 'dashboard 200': (r) => r.status === 200 });

    const notif = http.get(`${BASE_URL}/api/v1/notifications`, { headers: authHeaders });
    check(notif, { 'notifications 200': (r) => r.status === 200 });
  });

  if (account.role === 'ASESI') {
    group('03. LMS Material Access & Exam Listing', () => {
      const programs = http.get(`${BASE_URL}/api/v1/programs`, { headers: authHeaders });
      check(programs, { 'programs 200': (r) => r.status === 200 });

      const exams = http.get(`${BASE_URL}/api/v1/exams`, { headers: authHeaders });
      check(exams, { 'exams 200': (r) => r.status === 200 });

      const sessions = http.get(`${BASE_URL}/api/v1/exam-sessions/my`, { headers: authHeaders });
      check(sessions, { 'my sessions 200': (r) => r.status === 200 });
    });

    group('04. SEAQIL AI Assistant', () => {
      const aiRes = http.post(
        `${BASE_URL}/api/v1/ai/chat`,
        JSON.stringify({
          mode: 'tutor',
          message: 'Jelaskan struktur kalimat akademik bahasa Inggris untuk penulisan abstrak.',
        }),
        { headers: authHeaders }
      );
      aiTrend.add(aiRes.timings.duration);
      check(aiRes, { 'ai responds 200 or 403/429': (r) => [200, 403, 429].includes(r.status) });
    });
  }

  if (account.role === 'ADMIN') {
    group('05. Live Exam Monitoring & Validation Center', () => {
      const live = http.get(`${BASE_URL}/api/v1/monitoring/live`, { headers: authHeaders });
      check(live, { 'live monitoring 200': (r) => r.status === 200 });

      const val = http.get(`${BASE_URL}/api/v1/validations`, { headers: authHeaders });
      check(val, { 'validations 200': (r) => r.status === 200 });
    });
  }

  completedFlows.add(1);
  sleep(1);
}

export function handleSummary(data) {
  const dur = data.metrics.http_req_duration ? data.metrics.http_req_duration.values : {};
  const failed = data.metrics.http_req_failed ? data.metrics.http_req_failed.values : {};
  const reqs = data.metrics.http_reqs ? data.metrics.http_reqs.values : {};
  const summary = {
    profile: PROFILE,
    target_vus: TARGET_VUS,
    metrics: {
      avg_ms: dur.avg || 0,
      p50_ms: dur.med || 0,
      p95_ms: dur['p(95)'] || 0,
      p99_ms: dur['p(99)'] || 0,
      throughput_rps: reqs.rate || 0,
      error_rate: failed.rate || 0,
    },
  };
  return {
    stdout: `\n=== SEAQIL k6 Load Test Summary (${PROFILE}, ${TARGET_VUS} VUs) ===\n${JSON.stringify(summary, null, 2)}\n`,
  };
}
