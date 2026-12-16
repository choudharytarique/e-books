import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const COVERS_DIR = path.join(ROOT_DIR, 'uploads', 'covers');
const BOOKS_DIR = path.join(ROOT_DIR, 'uploads', 'books');

function escapePdfText(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function buildMultiPagePdf({ title, subtitle, author, pages }) {
  const objects = [];
  const addObject = (body) => {
    objects.push(body);
    return objects.length;
  };

  // 1: Catalog, 2: Pages (placeholder), 3: Helvetica, 4: Helvetica-Bold
  const catalogId = addObject('');
  const pagesId = addObject('');
  const fontRegularId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds = [];

  pages.forEach((pageContent, idx) => {
    const pageNum = idx + 1;
    const lines = [
      'BT',
      '/F2 11 Tf',
      '54 756 Td',
      `(E-BOOKS DIGITAL EDITION  |  ${escapePdfText(title.toUpperCase())}) Tj`,
      'ET',
      '0.18 0.85 0.96 RG 1 w 54 744 m 558 744 l S',
      'BT',
      '/F2 20 Tf',
      '54 704 Td',
      `(${escapePdfText(pageContent.heading)}) Tj`,
      'ET',
    ];

    if (pageNum === 1) {
      lines.push(
        'BT',
        '/F1 12 Tf',
        '54 678 Td',
        `(${escapePdfText(subtitle)}) Tj`,
        '0 -20 Td',
        `(By ${escapePdfText(author)}) Tj`,
        'ET'
      );
    }

    let y = pageNum === 1 ? 620 : 668;
    for (const paragraphLine of pageContent.lines) {
      lines.push('BT', '/F1 11.5 Tf', `54 ${y} Td`, `(${escapePdfText(paragraphLine)}) Tj`, 'ET');
      y -= 20;
    }

    lines.push(
      '0.35 0.40 0.50 RG 0.5 w 54 58 m 558 58 l S',
      'BT',
      '/F1 10 Tf',
      '54 40 Td',
      `(E-BOOKS - Discover. Read. Grow.) Tj`,
      '450 0 Td',
      `(Page ${pageNum} of ${pages.length}) Tj`,
      'ET'
    );

    const streamStr = lines.join('\n');
    const contentId = addObject(
      `<< /Length ${Buffer.byteLength(streamStr, 'utf8')} >>\nstream\n${streamStr}\nendstream`
    );
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  });

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];

  objects.forEach((body, idx) => {
    offsets.push(Buffer.byteLength(pdf, 'binary'));
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefStart = Buffer.byteLength(pdf, 'binary');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'binary');
}

function buildCoverSvg({ title, subtitle, author, category, accentA, accentB, badge }) {
  const safe = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const words = title.split(' ');
  const line1 = words.slice(0, Math.ceil(words.length / 2)).join(' ');
  const line2 = words.slice(Math.ceil(words.length / 2)).join(' ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 840" width="600" height="840">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070B14"/>
      <stop offset="55%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#090D18"/>
    </linearGradient>
    <linearGradient id="glow" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accentA}" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="${accentB}" stop-opacity="0.9"/>
    </linearGradient>
    <radialGradient id="orb" cx="72%" cy="28%" r="55%">
      <stop offset="0%" stop-color="${accentA}" stop-opacity="0.45"/>
      <stop offset="60%" stop-color="${accentB}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#070B14" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="840" fill="url(#bg)"/>
  <rect width="600" height="840" fill="url(#orb)"/>
  <g opacity="0.18" stroke="${accentA}" stroke-width="1">
    <line x1="0" y1="140" x2="600" y2="140"/>
    <line x1="0" y1="700" x2="600" y2="700"/>
    <line x1="60" y1="0" x2="60" y2="840"/>
  </g>
  <circle cx="430" cy="240" r="135" fill="none" stroke="url(#glow)" stroke-width="2.5" opacity="0.7"/>
  <circle cx="430" cy="240" r="95" fill="none" stroke="${accentB}" stroke-width="1.5" stroke-dasharray="6 8" opacity="0.65"/>
  <polygon points="430,150 510,285 350,285" fill="none" stroke="url(#glow)" stroke-width="2" opacity="0.8"/>
  <rect x="48" y="48" width="160" height="32" rx="16" fill="${accentA}" fill-opacity="0.16" stroke="${accentA}" stroke-opacity="0.55"/>
  <text x="128" y="69" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="${accentA}" text-anchor="middle" letter-spacing="2">${safe(badge)}</text>
  <text x="52" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#94A3B8" letter-spacing="3">${safe(category.toUpperCase())}</text>
  <text x="52" y="455" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="800" fill="#F8FAFC">${safe(line1)}</text>
  <text x="52" y="510" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="800" fill="url(#glow)">${safe(line2)}</text>
  <text x="52" y="556" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="#CBD5E1">${safe(subtitle.slice(0, 52))}</text>
  <rect x="52" y="605" width="90" height="4" rx="2" fill="url(#glow)"/>
  <text x="52" y="750" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#64748B" letter-spacing="2">AUTHOR</text>
  <text x="52" y="780" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" fill="#F1F5F9">${safe(author)}</text>
  <text x="548" y="780" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="800" fill="${accentA}" text-anchor="end" letter-spacing="3">E-BOOKS</text>
</svg>`;
}

const SAMPLES = [
  {
    coverFile: 'sample-neural-systems.svg',
    pdfFile: 'sample-neural-systems.pdf',
    title: 'Neural Systems Architecture',
    subtitle: 'Designing Resilient AI-First Platforms at Scale',
    author: 'Aarav Mehta',
    category: 'Technology & AI',
    badge: 'BESTSELLER',
    accentA: '#00F0FF',
    accentB: '#7C3AED',
    pageCount: 12,
    topic: 'distributed AI inference pipelines, low-latency retrieval, and production reliability',
  },
  {
    coverFile: 'sample-rupee-blueprint.svg',
    pdfFile: 'sample-rupee-blueprint.pdf',
    title: 'Rupee Compounding Blueprint',
    subtitle: 'Systematic Wealth Creation for Modern India',
    author: 'Rohan Kulkarni',
    category: 'Personal Finance',
    badge: 'TOP RATED',
    accentA: '#10B981',
    accentB: '#00F0FF',
    pageCount: 10,
    topic: 'disciplined index allocation, tax-efficient compounding, and risk control in INR',
  },
  {
    coverFile: 'sample-neon-monsoon.svg',
    pdfFile: 'sample-neon-monsoon.pdf',
    title: 'Neon Monsoon: Bengaluru 2099',
    subtitle: 'A Cyberpunk Mystery Across Orbiting Arcologies',
    author: 'Ananya Iyer',
    category: 'Sci-Fi & Cyberpunk',
    badge: 'FEATURED',
    accentA: '#F43F5E',
    accentB: '#8B5CF6',
    pageCount: 10,
    topic: 'Tara Rao tracing encrypted memory vaults beneath rain-slicked sky-rail towers',
  },
  {
    coverFile: 'sample-category-leader.svg',
    pdfFile: 'sample-category-leader.pdf',
    title: 'Zero to Category Leader',
    subtitle: 'Playbooks for Product-Led Growth in Emerging Markets',
    author: 'Diya Deshmukh',
    category: 'Business & Startups',
    badge: 'TRENDING',
    accentA: '#F59E0B',
    accentB: '#EC4899',
    pageCount: 10,
    topic: 'product-led acquisition loops, pricing experiments, and durable retention metrics',
  },
  {
    coverFile: 'sample-spatial-ui.svg',
    pdfFile: 'sample-spatial-ui.pdf',
    title: 'Spatial UI Craft',
    subtitle: 'Designing Tactile Digital Interfaces for Mobile & Glass',
    author: 'Vikramaditya Sen',
    category: 'Design & Creativity',
    badge: 'FREE EDITION',
    accentA: '#38BDF8',
    accentB: '#A855F7',
    pageCount: 8,
    topic: 'mobile ergonomics, dark-mode optical contrast, and fluid 60fps micro-interactions',
  },
  {
    coverFile: 'sample-deep-focus.svg',
    pdfFile: 'sample-deep-focus.pdf',
    title: 'Deep Focus Protocol',
    subtitle: 'Reclaiming Cognitive Bandwidth in an Always-On World',
    author: 'Aarav Mehta',
    category: 'Self-Growth & Mindset',
    badge: 'NEW RELEASE',
    accentA: '#22D3EE',
    accentB: '#6366F1',
    pageCount: 8,
    topic: 'attention hygiene, deep work blocks, and sustainable creative energy cycles',
  },
];

export function generateSampleAssets() {
  fs.mkdirSync(COVERS_DIR, { recursive: true });
  fs.mkdirSync(BOOKS_DIR, { recursive: true });

  const results = [];

  for (const item of SAMPLES) {
    const coverSvg = buildCoverSvg(item);
    const coverPath = path.join(COVERS_DIR, item.coverFile);
    fs.writeFileSync(coverPath, coverSvg, 'utf8');

    const pages = Array.from({ length: item.pageCount }, (_, idx) => {
      const n = idx + 1;
      if (n === 1) {
        return {
          heading: `Chapter 1: Foundations of ${item.title}`,
          lines: [
            `Welcome to the official E-BOOKS digital edition of ${item.title}.`,
            `This edition explores ${item.topic}.`,
            'Every chapter is structured for crisp readability across Android phones,',
            'tablets, and widescreen desktops inside the E-BOOKS PDF Reader.',
            '',
            'Key Takeaways in This Edition:',
            '1. Clear mental models grounded in real-world execution.',
            '2. Actionable checklists you can apply immediately.',
            '3. Progressive depth across chapters with zero fluff.',
          ],
        };
      }
      return {
        heading: `Chapter ${n}: Core Principles & Field Notes`,
        lines: [
          `Section ${n}.1 — Deepening your understanding of ${item.topic}.`,
          'Great systems and great habits compound when feedback loops are short,',
          'transparent, and intentionally designed around human constraints.',
          '',
          `Practice Exercise ${n}:`,
          '- Review your current workflow and identify the highest-leverage bottleneck.',
          '- Measure baseline outcomes before introducing new complexity.',
          '- Document decisions so future iterations build on verified learnings.',
          '',
          'Continue reading inside E-BOOKS — your page progress is saved automatically.',
        ],
      };
    });

    const pdfBuffer = buildMultiPagePdf({
      title: item.title,
      subtitle: item.subtitle,
      author: item.author,
      pages,
    });
    const pdfPath = path.join(BOOKS_DIR, item.pdfFile);
    fs.writeFileSync(pdfPath, pdfBuffer);
    results.push({ coverFile: item.coverFile, pdfFile: item.pdfFile, bytes: pdfBuffer.length });
  }

  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const generated = generateSampleAssets();
  console.log(`Generated ${generated.length} sample covers & PDFs:`, generated);
}
