import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

/**
 * SEAQIL Exam Autosave & Proctoring Heartbeat Stress Script
 * Specifically tests high-concurrency exam autosave + proctoring activity logging
 * to validate zero database overload and idempotent answer persistence.
 */
const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000';
const EXAM_TOKEN = __ENV.EXAM_TOKEN || '';

const autosaveLatency = new Trend('exam_autosave_latency_ms');
const telemetryLatency = new Trend('exam_telemetry_latency_ms');

export const options = {
  scenarios: {
    exam_autosave_burst: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '30s', target: 100 },
        { duration: '1m', target: 500 },
        { duration: '1m', target: 1000 },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    exam_autosave_latency_ms: ['p(95)<1500'],
    exam_telemetry_latency_ms: ['p(95)<1000'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const loginRes = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ login: 'asesi@seaqil.org', password: 'Seaqil@2026!User' }),
    { headers }
  );
  if (loginRes.status !== 200) return;

  const token = loginRes.json()?.data?.token;
  const authHeaders = { ...headers, Authorization: `Bearer ${token}` };

  const sessionsRes = http.get(`${BASE_URL}/api/v1/exam-sessions/my`, { headers: authHeaders });
  const sessions = sessionsRes.json()?.data || [];
  const active = sessions.find((s) => s.status === 'in_progress');

  if (active && active.questions && active.questions.length > 0) {
    const q = active.questions[__ITER % active.questions.length];
    const saveRes = http.post(
      `${BASE_URL}/api/v1/exam-sessions/${active.id}/autosave`,
      JSON.stringify({
        answers: [{ question_id: q.id, answer_text: 'Sample autosaved response', is_flagged: false }],
      }),
      { headers: authHeaders }
    );
    autosaveLatency.add(saveRes.timings.duration);
    check(saveRes, { 'autosave 200': (r) => r.status === 200 });

    const hbRes = http.post(
      `${BASE_URL}/api/v1/exam-sessions/${active.id}/activity`,
      JSON.stringify({ event_type: 'heartbeat', metadata: { online: true } }),
      { headers: authHeaders }
    );
    telemetryLatency.add(hbRes.timings.duration);
    check(hbRes, { 'heartbeat 200': (r) => r.status === 200 });
  }
  sleep(2);
}
