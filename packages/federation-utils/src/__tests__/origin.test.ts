import { describe, expect, it } from 'vitest';
import {
  isAllowedEntry,
  isTrustedOrigin,
  normalizeEntry,
  originOf,
  parseEntryUrl,
} from '../origin';

describe('parseEntryUrl', () => {
  it('parses http and https URLs', () => {
    expect(parseEntryUrl('http://localhost:5001/mf-manifest.json')?.protocol).toBe('http:');
    expect(parseEntryUrl('https://example.com/mf-manifest.json')?.protocol).toBe('https:');
  });

  it('rejects non-http schemes', () => {
    expect(parseEntryUrl('javascript:alert(1)')).toBeNull();
    expect(parseEntryUrl('file:///etc/passwd')).toBeNull();
    expect(parseEntryUrl('data:text/html,<script>')).toBeNull();
  });

  it('rejects malformed URLs', () => {
    expect(parseEntryUrl('not a url')).toBeNull();
  });
});

describe('isAllowedEntry', () => {
  it('allows http(s) entries', () => {
    expect(isAllowedEntry('http://localhost:5001/mf-manifest.json')).toBe(true);
  });

  it('rejects disallowed schemes', () => {
    expect(isAllowedEntry('javascript:alert(1)')).toBe(false);
  });
});

describe('originOf', () => {
  it('extracts the origin', () => {
    expect(originOf('http://localhost:5001/mf-manifest.json')).toBe('http://localhost:5001');
  });

  it('returns null for invalid entries', () => {
    expect(originOf('javascript:alert(1)')).toBeNull();
  });
});

describe('isTrustedOrigin', () => {
  it('trusts the local demo origins by default', () => {
    expect(isTrustedOrigin('http://localhost:5001/mf-manifest.json', false)).toBe(true);
    expect(isTrustedOrigin('http://127.0.0.1:5003/mf-manifest.json', false)).toBe(true);
  });

  it('does not trust an external origin without acknowledgement', () => {
    expect(isTrustedOrigin('https://evil.example.com/mf-manifest.json', false)).toBe(false);
  });

  it('trusts an external origin once acknowledged', () => {
    expect(isTrustedOrigin('https://evil.example.com/mf-manifest.json', true)).toBe(true);
  });

  it('never trusts an invalid entry', () => {
    expect(isTrustedOrigin('javascript:alert(1)', true)).toBe(false);
  });
});

describe('normalizeEntry', () => {
  it('trims whitespace', () => {
    expect(normalizeEntry('  http://localhost:5001/mf-manifest.json  ')).toBe(
      'http://localhost:5001/mf-manifest.json',
    );
  });
});
