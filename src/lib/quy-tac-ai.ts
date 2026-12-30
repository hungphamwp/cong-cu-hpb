// Dữ liệu, mẫu dựng sẵn và hàm sinh file quy tắc cho AI agent (công cụ quy-tac-ai).
// Định dạng từng file kiểm theo tài liệu chính thức ngày 24/12/2026:
// - CLAUDE.md: code.claude.com/docs/en/memory (nên dưới 200 dòng, nhập file khác bằng @duong/dan)
// - AGENTS.md: agents.md (Markdown thuần, không frontmatter); Codex gộp tối đa 32 KiB
// - Cursor: .cursor/rules/*.mdc, frontmatter description, globs, alwaysApply; nên dưới 500 dòng
// - GitHub Copilot: .github/copilot-instructions.md (Markdown thuần)
// - Gemini: GEMINI.md, nhập file khác bằng @./duong/dan.md
// - Windsurf: .windsurf/rules/*.md, frontmatter trigger: always_on; mỗi file tối đa 12.000 ký tự

export const NGAY_KIEM = '24/12/2026';

export type NgonNgu = 'vi' | 'en';

export interface DuAn {
  ten: string;
  moTa: string;
  loai: string;
  congNghe: string[];
  lenhCai: string;
  lenhDev: string;
  lenhBuild: string;
  lenhTest: string;
  lenhLint: string;
  lenhDinhDang: string;
  cauTruc: string;
  datTen: string;
  dinhDangCode: string;
  kieuCommit: 'conventional' | 'tieng-viet' | 'tu-do';
  quyUocKhac: string;
  cam: string[];
  khongSua: string;
  camKhac: string;
  kiem: string[];
  kiemKhac: string;
  traLoi: 'vi' | 'en' | 'theo-nguoi-hoi';
  ghiChuCode: 'vi' | 'en';
  /** ngôn ngữ viết file quy tắc */
  ngonNguFile: NgonNgu;
  ghiChuThem: string;
  /** CLAUDE.md và GEMINI.md chỉ nhập AGENTS.md thay vì chép đủ nội dung */
  nhapAgents: boolean;
}

export const LOAI_DU_AN = [
  { ma: 'web', vi: 'Website, ứng dụng web', en: 'Web app or website' },
  { ma: 'landing', vi: 'Trang đích (landing page)', en: 'Landing page' },
  { ma: 'wordpress', vi: 'Giao diện, plugin WordPress', en: 'WordPress theme or plugin' },
  { ma: 'api', vi: 'API, máy chủ', en: 'API or backend service' },
  { ma: 'di-dong', vi: 'App di động', en: 'Mobile app' },
  { ma: 'thu-vien', vi: 'Thư viện, gói npm, PyPI', en: 'Library or package' },
  { ma: 'script', vi: 'Script tự động, công cụ dòng lệnh', en: 'Automation script or CLI tool' },
  { ma: 'du-lieu', vi: 'Phân tích dữ liệu, AI', en: 'Data analysis or AI' },
] as const;

export const CONG_NGHE_GOI_Y = [
  'Next.js', 'React', 'Astro', 'Vue', 'Nuxt', 'Svelte', 'Tailwind CSS', 'shadcn/ui', 'TypeScript', 'JavaScript',
  'Node.js', 'Express', 'NestJS', 'Laravel', 'PHP', 'WordPress', 'WooCommerce', 'Python', 'FastAPI', 'Django',
  'Flask', 'React Native', 'Expo', 'Flutter', 'Supabase', 'PostgreSQL', 'MySQL', 'MongoDB', 'Prisma', 'Drizzle',
  'Docker', 'Cloudflare Workers', 'Vercel',
];

/** Điều cấm có sẵn: mã, chữ tiếng Việt, chữ tiếng Anh */
export const CAM_CO_SAN = [
  { ma: 'secret', vi: 'Không commit file .env, khoá API, mật khẩu hay bất kỳ bí mật nào.', en: 'Never commit .env files, API keys, passwords or any other secrets.' },
  { ma: 'build', vi: 'Không sửa tay file sinh ra khi build (dist/, build/, .next/).', en: 'Never edit generated build output (dist/, build/, .next/) by hand.' },
  { ma: 'thu-vien', vi: 'Không tự cài thêm thư viện khi chưa hỏi.', en: 'Do not add new dependencies without asking first.' },
  { ma: 'git', vi: 'Không xoá hay viết lại lịch sử git (force push, reset --hard, rebase nhánh chính).', en: 'Never rewrite or delete git history (force push, reset --hard, rebasing the main branch).' },
  { ma: 'csdl', vi: 'Không đổi cấu trúc cơ sở dữ liệu thật khi chưa hỏi.', en: 'Do not change the production database schema without asking.' },
  { ma: 'deploy', vi: 'Không deploy lên môi trường thật khi chưa được duyệt.', en: 'Do not deploy to production without approval.' },
  { ma: 'lock', vi: 'Không sửa tay file khoá phiên bản (package-lock.json, composer.lock, poetry.lock).', en: 'Do not hand-edit lock files (package-lock.json, composer.lock, poetry.lock).' },
  { ma: 'test', vi: 'Không xoá hay tắt bài kiểm đang hỏng để cho qua.', en: 'Do not delete or skip failing tests to make the suite pass.' },
] as const;

export const KIEM_CO_SAN = [
  { ma: 'lint', vi: 'Chạy lệnh lint, không còn lỗi.', en: 'Run the linter with no errors.' },
  { ma: 'test', vi: 'Chạy bài kiểm, tất cả phải đạt.', en: 'Run the tests; all must pass.' },
  { ma: 'build', vi: 'Chạy build thành công.', en: 'Make sure the build succeeds.' },
  { ma: 'giao-dien', vi: 'Sửa giao diện thì tự mở trang kiểm ở khung điện thoại và máy tính.', en: 'For UI changes, check the page at phone and desktop widths.' },
  { ma: 'diff', vi: 'Đọc lại toàn bộ thay đổi (git diff) trước khi báo.', en: 'Review the full diff before reporting.' },
  { ma: 'bao-cao', vi: 'Báo ngắn gọn đã làm gì, cách kiểm, việc còn dở; không báo xong khi còn lỗi.', en: 'Report briefly what changed, how it was verified and what is left; never claim done while errors remain.' },
] as const;

const NHAN = {
  vi: {
    tongQuan: 'Tổng quan',
    loai: 'Loại dự án',
    congNghe: 'Công nghệ',
    lenh: 'Lệnh thường dùng',
    cai: 'Cài đặt',
    dev: 'Chạy thử',
    build: 'Build',
    test: 'Kiểm thử',
    lint: 'Lint',
    dinhDang: 'Định dạng code',
    cauTruc: 'Cấu trúc thư mục',
    quyUoc: 'Quy ước code',
    datTen: 'Đặt tên',
    dinhDangCode: 'Định dạng',
    commit: 'Commit',
    commitKieu: {
      conventional: 'Theo Conventional Commits: `feat: ...`, `fix: ...`, `docs: ...`, mỗi commit 1 việc.',
      'tieng-viet': 'Lời commit tiếng Việt có dấu, câu ngắn nói rõ đã đổi gì, mỗi commit 1 việc.',
      'tu-do': '',
    },
    ghiChuCode: { vi: 'Ghi chú trong code viết bằng tiếng Việt có dấu.', en: 'Ghi chú trong code viết bằng tiếng Anh.' },
    cam: 'Điều cấm',
    khongSua: 'Không sửa',
    kiem: 'Trước khi báo xong',
    traLoi: 'Cách trả lời',
    traLoiKieu: {
      vi: 'Luôn trả lời bằng tiếng Việt có dấu, ngắn gọn, đi thẳng vào việc.',
      en: 'Luôn trả lời bằng tiếng Anh.',
      'theo-nguoi-hoi': 'Trả lời bằng ngôn ngữ người hỏi đang dùng.',
    },
    ghiChuThem: 'Ghi chú thêm',
    chuaDat: 'Dự án chưa đặt tên',
    nhapTu: () => 'Quy tắc chung của dự án nằm ở AGENTS.md, đọc và làm theo:',
    moTaCursor: (t: string) => `Quy tắc chung của dự án ${t}`,
  },
  en: {
    tongQuan: 'Overview',
    loai: 'Project type',
    congNghe: 'Tech stack',
    lenh: 'Common commands',
    cai: 'Install',
    dev: 'Dev server',
    build: 'Build',
    test: 'Test',
    lint: 'Lint',
    dinhDang: 'Format',
    cauTruc: 'Project structure',
    quyUoc: 'Code conventions',
    datTen: 'Naming',
    dinhDangCode: 'Formatting',
    commit: 'Commits',
    commitKieu: {
      conventional: 'Follow Conventional Commits: `feat: ...`, `fix: ...`, `docs: ...`, one change per commit.',
      'tieng-viet': 'Write commit messages in Vietnamese with diacritics, short and specific, one change per commit.',
      'tu-do': '',
    },
    ghiChuCode: { vi: 'Write code comments in Vietnamese.', en: 'Write code comments in English.' },
    cam: 'Never do',
    khongSua: 'Do not modify',
    kiem: 'Before saying you are done',
    traLoi: 'Response style',
    traLoiKieu: {
      vi: 'Always reply in Vietnamese with full diacritics, concise and to the point.',
      en: 'Always reply in English, concise and to the point.',
      'theo-nguoi-hoi': 'Reply in the language the user writes in.',
    },
    ghiChuThem: 'Additional notes',
    chuaDat: 'Untitled project',
    nhapTu: () => 'Shared project rules live in AGENTS.md; read and follow them:',
    moTaCursor: (t: string) => `General rules for the ${t} project`,
  },
};

const dong = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Nội dung chung (Markdown) dùng cho mọi file */
export function noiDungChung(d: DuAn): string {
  const n = NHAN[d.ngonNguFile];
  const en = d.ngonNguFile === 'en';
  const ra: string[] = [];
  ra.push(`# ${d.ten.trim() || n.chuaDat}`);
  if (d.moTa.trim()) ra.push('', d.moTa.trim());

  const loai = LOAI_DU_AN.find((l) => l.ma === d.loai);
  if (loai || d.congNghe.length) {
    ra.push('', `## ${n.tongQuan}`, '');
    if (loai) ra.push(`- ${n.loai}: ${en ? loai.en : loai.vi}`);
    if (d.congNghe.length) ra.push(`- ${n.congNghe}: ${d.congNghe.join(', ')}`);
  }

  const lenh: [string, string][] = (
    [
      [n.cai, d.lenhCai],
      [n.dev, d.lenhDev],
      [n.build, d.lenhBuild],
      [n.test, d.lenhTest],
      [n.lint, d.lenhLint],
      [n.dinhDang, d.lenhDinhDang],
    ] as [string, string][]
  ).filter(([, l]) => l.trim());
  if (lenh.length) {
    ra.push('', `## ${n.lenh}`, '');
    for (const [ten, l] of lenh) ra.push(`- ${ten}: \`${l.trim()}\``);
  }

  if (d.cauTruc.trim()) {
    ra.push('', `## ${n.cauTruc}`, '', '```text', d.cauTruc.replace(/\s+$/, ''), '```');
  }

  const quyUoc: string[] = [];
  if (d.datTen.trim()) quyUoc.push(`- ${n.datTen}: ${d.datTen.trim()}`);
  if (d.dinhDangCode.trim()) quyUoc.push(`- ${n.dinhDangCode}: ${d.dinhDangCode.trim()}`);
  if (n.commitKieu[d.kieuCommit]) quyUoc.push(`- ${n.commit}: ${n.commitKieu[d.kieuCommit]}`);
  quyUoc.push(`- ${n.ghiChuCode[d.ghiChuCode]}`);
  for (const x of dong(d.quyUocKhac)) quyUoc.push(`- ${x.replace(/^[-*]\s*/, '')}`);
  ra.push('', `## ${n.quyUoc}`, '', ...quyUoc);

  const cam: string[] = [];
  for (const c of CAM_CO_SAN) if (d.cam.includes(c.ma)) cam.push(`- ${en ? c.en : c.vi}`);
  const khongSua = dong(d.khongSua);
  if (khongSua.length) cam.push(`- ${n.khongSua}: ${khongSua.map((f) => `\`${f.replace(/`/g, '')}\``).join(', ')}`);
  for (const x of dong(d.camKhac)) cam.push(`- ${x.replace(/^[-*]\s*/, '')}`);
  if (cam.length) ra.push('', `## ${n.cam}`, '', ...cam);

  const kiem: string[] = [];
  let i = 1;
  for (const k of KIEM_CO_SAN) if (d.kiem.includes(k.ma)) kiem.push(`${i++}. ${en ? k.en : k.vi}`);
  for (const x of dong(d.kiemKhac)) kiem.push(`${i++}. ${x.replace(/^(\d+[.)]|[-*])\s*/, '')}`);
  if (kiem.length) ra.push('', `## ${n.kiem}`, '', ...kiem);

  ra.push('', `## ${n.traLoi}`, '', `- ${n.traLoiKieu[d.traLoi]}`);
  if (d.ghiChuThem.trim()) ra.push('', `## ${n.ghiChuThem}`, '', d.ghiChuThem.trim());
  return ra.join('\n') + '\n';
}

export interface DinhDangFile {
  ma: string;
  duongDan: string;
  cong: string;
  /** giới hạn khuyên dùng */
  toiDaDong?: number;
  toiDaKyTu?: number;
  toiDaByte?: number;
  ghiChu: string;
  nguon: string;
}

export const DINH_DANG: DinhDangFile[] = [
  { ma: 'claude', duongDan: 'CLAUDE.md', cong: 'Claude Code', toiDaDong: 200, ghiChu: 'Claude Code tự đọc khi mở dự án. Anthropic khuyên giữ dưới 200 dòng.', nguon: 'https://code.claude.com/docs/en/memory' },
  { ma: 'agents', duongDan: 'AGENTS.md', cong: 'Codex và nhiều agent', toiDaByte: 32 * 1024, ghiChu: 'Chuẩn chung: Codex, Cursor, Copilot, Jules, Gemini, Windsurf, Zed… cùng đọc. Codex chỉ gộp tối đa 32 KiB.', nguon: 'https://agents.md/' },
  { ma: 'cursor', duongDan: '.cursor/rules/du-an.mdc', cong: 'Cursor', toiDaDong: 500, ghiChu: 'Quy tắc dự án của Cursor, alwaysApply: true để luôn áp. Cursor chỉ nhận đuôi .mdc trong thư mục này, khuyên dưới 500 dòng; file .cursorrules cũ sắp bị bỏ.', nguon: 'https://docs.grok.com/build/agents-window/rules' },
  { ma: 'copilot', duongDan: '.github/copilot-instructions.md', cong: 'GitHub Copilot', ghiChu: 'Hướng dẫn chung cho Copilot trong VS Code và trên GitHub.', nguon: 'https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions' },
  { ma: 'gemini', duongDan: 'GEMINI.md', cong: 'Gemini CLI, Antigravity', ghiChu: 'File ngữ cảnh của Gemini CLI. Muốn dùng chung AGENTS.md thì đặt context.fileName trong settings.json.', nguon: 'https://geminicli.com/docs/cli/gemini-md/' },
  { ma: 'windsurf', duongDan: '.windsurf/rules/du-an.md', cong: 'Windsurf', toiDaKyTu: 12000, ghiChu: 'Quy tắc luôn áp (trigger: always_on). Mỗi file tối đa 12.000 ký tự. Bản mới Devin Desktop vẫn nhập thư mục .windsurf/rules.', nguon: 'https://docs.devin.ai/windsurf/plugins/cascade/memories' },
];

/** Sinh nội dung 1 file theo định dạng */
export function sinhFile(ma: string, d: DuAn): string {
  const than = noiDungChung(d);
  const n = NHAN[d.ngonNguFile];
  const ten = d.ten.trim() || n.chuaDat;
  switch (ma) {
    case 'claude':
      return d.nhapAgents ? `# ${ten}\n\n${n.nhapTu()}\n\n@AGENTS.md\n` : than;
    case 'gemini':
      return d.nhapAgents ? `# ${ten}\n\n${n.nhapTu()}\n\n@./AGENTS.md\n` : than;
    case 'cursor':
      return `---\ndescription: ${n.moTaCursor(ten).replace(/\n/g, ' ')}\nalwaysApply: true\n---\n\n${than}`;
    case 'windsurf':
      return `---\ntrigger: always_on\n---\n\n${than}`;
    default:
      return than;
  }
}

export interface CanhBao {
  muc: 'ok' | 'vang' | 'do';
  chu: string;
}

/** Đếm dòng, ký tự, byte và cảnh báo độ dài theo giới hạn của từng công cụ */
export function doDai(dd: DinhDangFile, noiDung: string): { dong: number; kyTu: number; byte: number; canhBao: CanhBao } {
  const dongSo = noiDung ? noiDung.replace(/\n$/, '').split('\n').length : 0;
  const kyTu = Array.from(noiDung).length;
  const byte = new TextEncoder().encode(noiDung).length;
  let canhBao: CanhBao = { muc: 'ok', chu: 'Độ dài vừa phải' };
  if (dd.toiDaDong) {
    if (dongSo > dd.toiDaDong) canhBao = { muc: 'do', chu: `Dài ${dongSo} dòng, quá mức khuyên dùng ${dd.toiDaDong} dòng của ${dd.cong}. Nên tách bớt hoặc rút gọn.` };
    else if (dongSo > dd.toiDaDong * 0.8) canhBao = { muc: 'vang', chu: `Gần chạm mức ${dd.toiDaDong} dòng khuyên dùng.` };
  }
  if (dd.toiDaKyTu) {
    if (kyTu > dd.toiDaKyTu) canhBao = { muc: 'do', chu: `Dài ${kyTu.toLocaleString('vi-VN')} ký tự, ${dd.cong} chỉ đọc tối đa ${dd.toiDaKyTu.toLocaleString('vi-VN')} ký tự mỗi file.` };
    else if (kyTu > dd.toiDaKyTu * 0.8) canhBao = { muc: 'vang', chu: `Gần chạm giới hạn ${dd.toiDaKyTu.toLocaleString('vi-VN')} ký tự.` };
  }
  if (dd.toiDaByte) {
    if (byte > dd.toiDaByte) canhBao = { muc: 'do', chu: `Nặng ${(byte / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} KiB, Codex chỉ đọc 32 KiB đầu.` };
    else if (byte > dd.toiDaByte * 0.8) canhBao = { muc: 'vang', chu: 'Gần chạm giới hạn 32 KiB của Codex.' };
  }
  // file quy tắc quá dài làm agent tốn token mỗi lượt và dễ bỏ sót ý
  if (canhBao.muc === 'ok' && dongSo > 300) canhBao = { muc: 'vang', chu: 'File khá dài: agent đọc lại mỗi lượt nên tốn token, dễ bỏ sót ý. Nên giữ ý quan trọng nhất.' };
  return { dong: dongSo, kyTu, byte, canhBao };
}

const RONG: DuAn = {
  ten: '',
  moTa: '',
  loai: 'web',
  congNghe: [],
  lenhCai: '',
  lenhDev: '',
  lenhBuild: '',
  lenhTest: '',
  lenhLint: '',
  lenhDinhDang: '',
  cauTruc: '',
  datTen: '',
  dinhDangCode: '',
  kieuCommit: 'conventional',
  quyUocKhac: '',
  cam: ['secret', 'build', 'thu-vien', 'git'],
  khongSua: '',
  camKhac: '',
  kiem: ['lint', 'test', 'build', 'bao-cao'],
  kiemKhac: '',
  traLoi: 'vi',
  ghiChuCode: 'vi',
  ngonNguFile: 'vi',
  ghiChuThem: '',
  nhapAgents: false,
};

export const duAnRong = (): DuAn => structuredClone(RONG);

export interface Mau {
  ma: string;
  ten: string;
  icon: string;
  du: Partial<DuAn>;
}

export const MAU: Mau[] = [
  {
    ma: 'nextjs',
    ten: 'Web Next.js + Tailwind',
    icon: 'ph:browser',
    du: {
      ten: 'Web bán hàng',
      moTa: 'Website bán hàng dùng Next.js App Router, giao diện Tailwind CSS và shadcn/ui, dữ liệu trên Supabase.',
      loai: 'web',
      congNghe: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'shadcn/ui', 'Supabase'],
      lenhCai: 'npm install',
      lenhDev: 'npm run dev',
      lenhBuild: 'npm run build',
      lenhTest: 'npm test',
      lenhLint: 'npm run lint',
      lenhDinhDang: 'npx prettier --write .',
      cauTruc: 'app/            trang và route (App Router)\ncomponents/     thành phần giao diện dùng lại\ncomponents/ui/  thành phần shadcn/ui, không sửa tay\nlib/            hàm tiện ích, kết nối Supabase\npublic/         ảnh, font tĩnh',
      datTen: 'Component PascalCase, hàm và biến camelCase, file route theo chữ thường có gạch nối.',
      dinhDangCode: 'Prettier mặc định, 2 dấu cách, nháy đơn.',
      quyUocKhac: 'Ưu tiên Server Component; chỉ thêm "use client" khi cần trạng thái hoặc sự kiện.\nDùng lớp Tailwind, không viết CSS riêng nếu Tailwind làm được.',
      cam: ['secret', 'build', 'thu-vien', 'git', 'lock'],
      khongSua: 'components/ui/\n.env.local',
      kiem: ['lint', 'test', 'build', 'giao-dien', 'bao-cao'],
    },
  },
  {
    ma: 'astro',
    ten: 'Landing Astro',
    icon: 'ph:rocket-launch',
    du: {
      ten: 'Landing page khoá học',
      moTa: 'Trang đích giới thiệu khoá học, dựng bằng Astro và Tailwind CSS v4, tối ưu tốc độ và SEO.',
      loai: 'landing',
      congNghe: ['Astro', 'Tailwind CSS', 'TypeScript'],
      lenhCai: 'npm install',
      lenhDev: 'npm run dev',
      lenhBuild: 'npx astro build',
      lenhTest: '',
      lenhLint: 'npx astro check',
      cauTruc: 'src/pages/       mỗi file là 1 trang\nsrc/components/  khối giao diện\nsrc/layouts/     khung trang chung\nsrc/styles/      CSS toàn trang, token màu trong @theme\npublic/          ảnh, favicon',
      datTen: 'Component Astro PascalCase, lớp CSS chữ thường có gạch nối.',
      dinhDangCode: 'Prettier với prettier-plugin-astro.',
      quyUocKhac: 'Ảnh dùng định dạng WebP hoặc AVIF, có width và height.\nMỗi trang có title dưới 60 ký tự và description dưới 160 ký tự.',
      cam: ['secret', 'build', 'thu-vien', 'git'],
      kiem: ['lint', 'build', 'giao-dien', 'bao-cao'],
    },
  },
  {
    ma: 'wordpress',
    ten: 'Giao diện WordPress',
    icon: 'ph:layout',
    du: {
      ten: 'Theme WordPress công ty',
      moTa: 'Child theme WordPress cho website công ty, dùng hook và template của theme cha, không sửa theme cha.',
      loai: 'wordpress',
      congNghe: ['WordPress', 'PHP', 'JavaScript', 'MySQL'],
      lenhCai: 'composer install',
      lenhDev: 'wp server',
      lenhBuild: 'npm run build',
      lenhTest: '',
      lenhLint: 'vendor/bin/phpcs --standard=WordPress .',
      cauTruc: 'functions.php   nạp file, đăng ký hook\ninc/            các file PHP chức năng\ntemplate-parts/ phần giao diện dùng lại\nassets/         CSS, JS, ảnh\nlanguages/      file dịch',
      datTen: 'Hàm PHP có tiền tố riêng của theme, snake_case; hook đặt tên theo tiền tố.',
      dinhDangCode: 'Theo WordPress Coding Standards.',
      quyUocKhac: 'Mọi dữ liệu xuất ra phải escape (esc_html, esc_attr, esc_url); dữ liệu nhận vào phải sanitize và kiểm nonce.\nChuỗi hiển thị bọc trong __() hoặc _e() để dịch được.',
      cam: ['secret', 'git', 'csdl', 'deploy'],
      khongSua: 'wp-admin/\nwp-includes/\nwp-content/themes/<theme cha>/',
      kiem: ['lint', 'giao-dien', 'bao-cao'],
    },
  },
  {
    ma: 'laravel',
    ten: 'API Laravel',
    icon: 'ph:database',
    du: {
      ten: 'API quản lý đơn hàng',
      moTa: 'API REST bằng Laravel phục vụ app bán hàng, cơ sở dữ liệu MySQL, xác thực bằng Sanctum.',
      loai: 'api',
      congNghe: ['Laravel', 'PHP', 'MySQL', 'Docker'],
      lenhCai: 'composer install',
      lenhDev: 'php artisan serve',
      lenhBuild: '',
      lenhTest: 'php artisan test',
      lenhLint: 'vendor/bin/pint --test',
      lenhDinhDang: 'vendor/bin/pint',
      cauTruc: 'app/Http/Controllers/  controller mỏng, gọi service\napp/Services/          xử lý nghiệp vụ\napp/Models/            Eloquent model\ndatabase/migrations/   thay đổi cấu trúc bảng\nroutes/api.php         route API\ntests/                 bài kiểm Feature và Unit',
      datTen: 'Class PascalCase, phương thức camelCase, bảng số nhiều snake_case.',
      dinhDangCode: 'Laravel Pint (chuẩn PSR-12).',
      quyUocKhac: 'Kiểm dữ liệu vào bằng Form Request.\nThay đổi bảng luôn qua migration mới, không sửa migration đã chạy.',
      cam: ['secret', 'git', 'csdl', 'deploy', 'lock', 'test'],
      khongSua: 'vendor/\ndatabase/migrations/ đã chạy trên máy chủ',
      kiem: ['lint', 'test', 'diff', 'bao-cao'],
    },
  },
  {
    ma: 'python',
    ten: 'Script Python',
    icon: 'ph:terminal-window',
    du: {
      ten: 'Script tự động báo cáo',
      moTa: 'Script Python lấy số liệu từ Google Sheets, tổng hợp và gửi báo cáo qua Telegram mỗi sáng.',
      loai: 'script',
      congNghe: ['Python'],
      lenhCai: 'python -m venv .venv && .venv/bin/pip install -r requirements.txt',
      lenhDev: '.venv/bin/python main.py --thu',
      lenhBuild: '',
      lenhTest: '.venv/bin/pytest',
      lenhLint: '.venv/bin/ruff check .',
      lenhDinhDang: '.venv/bin/ruff format .',
      cauTruc: 'main.py        điểm chạy chính\nnguon/         đọc dữ liệu\nbao_cao/       tổng hợp, định dạng\ntests/         bài kiểm pytest',
      datTen: 'Hàm và biến snake_case, hằng số VIẾT_HOA.',
      dinhDangCode: 'Ruff format, có gợi ý kiểu (type hints) cho hàm công khai.',
      quyUocKhac: 'Đọc khoá và token từ biến môi trường, không ghi thẳng trong code.\nCó cờ --thu để chạy thử, không gửi tin thật.',
      cam: ['secret', 'thu-vien', 'git'],
      kiem: ['lint', 'test', 'bao-cao'],
    },
  },
  {
    ma: 'fastapi',
    ten: 'API FastAPI',
    icon: 'ph:lightning',
    du: {
      ten: 'API chatbot',
      moTa: 'Dịch vụ FastAPI nhận tin nhắn, gọi mô hình AI và lưu lịch sử hội thoại vào PostgreSQL.',
      loai: 'api',
      congNghe: ['Python', 'FastAPI', 'PostgreSQL', 'Docker'],
      lenhCai: 'uv sync',
      lenhDev: 'uv run fastapi dev app/main.py',
      lenhBuild: 'docker build -t api-chatbot .',
      lenhTest: 'uv run pytest',
      lenhLint: 'uv run ruff check .',
      lenhDinhDang: 'uv run ruff format .',
      cauTruc: 'app/main.py      khởi tạo ứng dụng\napp/routers/     route theo nhóm\napp/models/      model dữ liệu\napp/services/    nghiệp vụ, gọi mô hình AI\ntests/           bài kiểm pytest',
      datTen: 'snake_case cho hàm, biến, file; PascalCase cho class và model Pydantic.',
      dinhDangCode: 'Ruff format, type hints đầy đủ.',
      quyUocKhac: 'Mọi route có model Pydantic cho dữ liệu vào và ra.\nHàm gọi mạng dùng async.',
      cam: ['secret', 'thu-vien', 'git', 'csdl', 'deploy'],
      kiem: ['lint', 'test', 'build', 'bao-cao'],
    },
  },
  {
    ma: 'expo',
    ten: 'App React Native (Expo)',
    icon: 'ph:device-mobile',
    du: {
      ten: 'App đặt lịch spa',
      moTa: 'App di động đặt lịch spa cho iOS và Android, dựng bằng Expo Router và TypeScript.',
      loai: 'di-dong',
      congNghe: ['React Native', 'Expo', 'TypeScript', 'Supabase'],
      lenhCai: 'npm install',
      lenhDev: 'npx expo start',
      lenhBuild: 'npx eas build --profile preview',
      lenhTest: 'npm test',
      lenhLint: 'npx expo lint',
      cauTruc: 'app/          màn hình theo Expo Router\ncomponents/   thành phần dùng lại\nhooks/        hook dùng chung\nassets/       ảnh, font',
      datTen: 'Component PascalCase, hook bắt đầu bằng use.',
      dinhDangCode: 'Prettier mặc định.',
      quyUocKhac: 'Vùng bấm tối thiểu 44 điểm, chữ đọc được khi bật cỡ chữ lớn.\nThêm thư viện native thì dùng npx expo install để đúng phiên bản.',
      cam: ['secret', 'thu-vien', 'git', 'lock'],
      kiem: ['lint', 'test', 'giao-dien', 'bao-cao'],
    },
  },
  {
    ma: 'thu-vien',
    ten: 'Thư viện npm TypeScript',
    icon: 'ph:package',
    du: {
      ten: 'Thư viện định dạng tiền Việt',
      moTa: 'Gói npm nhỏ, không phụ thuộc, định dạng số tiền và đọc số thành chữ tiếng Việt.',
      loai: 'thu-vien',
      congNghe: ['TypeScript', 'Node.js'],
      lenhCai: 'npm install',
      lenhDev: 'npm run dev',
      lenhBuild: 'npm run build',
      lenhTest: 'npm test',
      lenhLint: 'npm run lint',
      cauTruc: 'src/       mã nguồn\ntests/     bài kiểm\ndist/      bản build, không sửa tay',
      datTen: 'camelCase cho hàm, PascalCase cho kiểu.',
      dinhDangCode: 'Prettier, strict TypeScript.',
      quyUocKhac: 'Mọi hàm xuất ra có JSDoc và bài kiểm đi kèm.\nĐổi API công khai thì ghi vào CHANGELOG.md và tăng phiên bản theo SemVer.',
      cam: ['secret', 'build', 'thu-vien', 'git', 'test'],
      kiem: ['lint', 'test', 'build', 'diff', 'bao-cao'],
    },
  },
];

export const apMau = (m: Mau, ngonNguFile: NgonNgu = 'vi'): DuAn => ({ ...duAnRong(), ...structuredClone(m.du), ngonNguFile });

/** Tên file khi tải riêng: phần cuối đường dẫn */
export const tenTai = (duongDan: string) => duongDan.split('/').pop() ?? duongDan;
