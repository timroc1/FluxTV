import { EpgProgram } from './types';

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getAttr(attrString: string, name: string): string {
  const re = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i');
  const m = re.exec(attrString);
  return m ? decodeXmlEntities(m[1].trim()) : '';
}

function getTagText(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = re.exec(block);
  return m ? decodeXmlEntities(m[1].trim()) : '';
}

export function parseXmltvTimestamp(raw: string): number {
  if (!raw || !raw.trim()) return 0;
  const parts = raw.trim().split(/\s+/, 2);
  const digits = parts[0].slice(0, 14);
  if (digits.length < 14 || !/^\d{14}$/.test(digits)) return 0;

  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6)) - 1;
  const day = Number(digits.slice(6, 8));
  const hour = Number(digits.slice(8, 10));
  const min = Number(digits.slice(10, 12));
  const sec = Number(digits.slice(12, 14));

  let offsetMinutes = 0;
  if (parts[1]) {
    const off = parts[1].trim();
    const m = /^([+-])(\d{2}):?(\d{2})$/.exec(off);
    if (m) {
      const sign = m[1] === '-' ? -1 : 1;
      offsetMinutes = sign * (Number(m[2]) * 60 + Number(m[3]));
    }
  }

  return Date.UTC(year, month, day, hour, min, sec) - offsetMinutes * 60_000;
}

export function parseXmltvText(xmlText: string): EpgProgram[] {
  const programs: EpgProgram[] = [];
  const progRe = /<programme\s+([^>]*)>([\s\S]*?)<\/programme>/gi;
  let m: RegExpExecArray | null;
  let counter = 0;

  while ((m = progRe.exec(xmlText)) !== null) {
    const attrs = m[1];
    const body = m[2];
    const channel = getAttr(attrs, 'channel');
    const startMs = parseXmltvTimestamp(getAttr(attrs, 'start'));
    const endMs = parseXmltvTimestamp(getAttr(attrs, 'stop'));

    if (!channel || startMs <= 0 || endMs <= startMs) continue;
    counter++;

    programs.push({
      id: `${channel}_${startMs}_${counter}`,
      epgChannelId: channel,
      title: getTagText(body, 'title') || 'Scheduled Program',
      description: getTagText(body, 'desc'),
      startTimeEpochMs: startMs,
      endTimeEpochMs: endMs,
      category: getTagText(body, 'category')
    });
  }

  return programs;
}
