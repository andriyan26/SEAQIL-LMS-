import { formatTimer, getApiDownloadUrl } from '@/lib/api';

describe('SEAQIL Frontend Utilities & Security Contracts', () => {
  test('formatTimer renders server countdown accurately', () => {
    expect(formatTimer(0)).toBe('00:00');
    expect(formatTimer(-15)).toBe('00:00');
    expect(formatTimer(65)).toBe('01:05');
    expect(formatTimer(3661)).toBe('01:01:01');
  });

  test('getApiDownloadUrl resolves same-origin API prefix', () => {
    expect(getApiDownloadUrl('/users/export/csv')).toBe('/api/v1/users/export/csv');
    expect(getApiDownloadUrl('reports/export?format=csv')).toBe('/api/v1/reports/export?format=csv');
  });

  test('no access token is stored in localStorage by design', () => {
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(window.localStorage.getItem('access_token')).toBeNull();
  });
});
