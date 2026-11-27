import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createOnboardingServer } = require('../electron/onboardingServer.cjs');

describe('onboardingServer (Windows QR HTTP server)', () => {
  it('serves dark mobile web form and accepts M3U & Xtream submissions', async () => {
    const received: unknown[] = [];
    const srv = await createOnboardingServer(0, (sub: unknown) => received.push(sub));
    try {
      const base = `http://127.0.0.1:${srv.port}`;
      expect(srv.qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);

      const getRes = await fetch(`${base}/`);
      expect(getRes.status).toBe(200);
      const html = await getRes.text();
      expect(html).toContain('LuminaTV');
      expect(html).toContain('/api/playlist');

      const m3uRes = await fetch(`${base}/api/playlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'm3u',
          name: 'Office PC',
          m3uUrl: 'https://iptv.example/list.m3u8',
          epgUrl: 'https://iptv.example/epg.xml'
        })
      });
      expect(m3uRes.status).toBe(200);

      const xtRes = await fetch(`${base}/api/playlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'xtream',
          name: 'Living Room',
          serverUrl: 'http://panel.example:8080',
          username: 'tim',
          password: 'secret'
        })
      });
      expect(xtRes.status).toBe(200);

      const badRes = await fetch(`${base}/api/playlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'm3u', name: 'Bad', m3uUrl: '' })
      });
      expect(badRes.status).toBe(400);

      expect(received).toHaveLength(2);
      expect(received[0]).toEqual({
        mode: 'm3u',
        name: 'Office PC',
        m3uUrl: 'https://iptv.example/list.m3u8',
        epgUrl: 'https://iptv.example/epg.xml'
      });
      expect(received[1]).toEqual({
        mode: 'xtream',
        name: 'Living Room',
        serverUrl: 'http://panel.example:8080',
        username: 'tim',
        password: 'secret'
      });
    } finally {
      await srv.close();
    }
  });
});
