// Dựng Markdown đơn giản thành HTML để xem trước file quy tắc: frontmatter, tiêu đề, danh sách,
// khối mã, mã trong dòng, chữ đậm, đoạn văn. Mọi chữ được escape trước nên không chạy được mã lạ.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function trongDong(s: string): string {
  // tách mã trong dòng ra trước để không đụng dấu ** bên trong
  return esc(s)
    .split(/(`[^`]+`)/g)
    .map((p) => (p.startsWith('`') && p.endsWith('`') && p.length > 1 ? `<code>${p.slice(1, -1)}</code>` : p.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')))
    .join('');
}

export function dungMarkdown(md: string): string {
  const dong = md.replace(/\r\n/g, '\n').split('\n');
  const ra: string[] = [];
  let i = 0;
  if (dong[0] === '---') {
    const het = dong.indexOf('---', 1);
    if (het > 0) {
      ra.push(`<pre class="frontmatter"><code>${esc(dong.slice(0, het + 1).join('\n'))}</code></pre>`);
      i = het + 1;
    }
  }
  let ds: 'ul' | 'ol' | null = null;
  let doan: string[] = [];
  const dongDoan = () => {
    if (doan.length) ra.push(`<p>${trongDong(doan.join(' '))}</p>`);
    doan = [];
  };
  const dongDs = () => {
    if (ds) ra.push(`</${ds}>`);
    ds = null;
  };
  for (; i < dong.length; i++) {
    const d = dong[i];
    if (d.startsWith('```')) {
      dongDoan();
      dongDs();
      const ma: string[] = [];
      for (i++; i < dong.length && !dong[i].startsWith('```'); i++) ma.push(dong[i]);
      ra.push(`<pre><code>${esc(ma.join('\n'))}</code></pre>`);
      continue;
    }
    const td = /^(#{1,4})\s+(.*)$/.exec(d);
    if (td) {
      dongDoan();
      dongDs();
      const cap = td[1].length;
      ra.push(`<h${cap}>${trongDong(td[2])}</h${cap}>`);
      continue;
    }
    const ul = /^\s*[-*]\s+(.*)$/.exec(d);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(d);
    if (ul || ol) {
      dongDoan();
      const kieu = ul ? 'ul' : 'ol';
      if (ds !== kieu) {
        dongDs();
        ra.push(`<${kieu}>`);
        ds = kieu;
      }
      ra.push(`<li>${trongDong((ul ?? ol)![1])}</li>`);
      continue;
    }
    if (!d.trim()) {
      dongDoan();
      dongDs();
      continue;
    }
    dongDs();
    doan.push(d.trim());
  }
  dongDoan();
  dongDs();
  return ra.join('\n');
}
