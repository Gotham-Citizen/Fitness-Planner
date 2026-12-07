// Monthly report email. Resend is called straight from the Worker with a
// secret API key; the sender domain is also a secret/config value so neither
// ends up in the client bundle or version control.

interface EmailCopy {
  subject: string
  greeting: string
  intro: string
  sessions: string
  days: string
  sets: string
  reps: string
  volume: string
  kcal: string
  streak: string
  weight: string
  empty: string
  footer: string
  volumeUnit: string
  kcalUnit: string
}

type Language = 'en' | 'zh' | 'es'

const COPY: Record<Language, EmailCopy> = {
  en: {
    subject: 'Your {{month}} workout report',
    greeting: 'Hi {{name}},',
    intro: 'Here is your Fitness Planner recap for {{month}}.',
    sessions: 'Workouts completed',
    days: 'Days trained',
    sets: 'Sets logged',
    reps: 'Total reps',
    volume: 'Volume lifted',
    kcal: 'Estimated calories',
    streak: 'Current day streak',
    weight: 'Bodyweight change',
    empty: 'No workouts logged this month — your next session is waiting.',
    footer: 'Sent automatically on the 1st of each month by Fitness Planner.',
    volumeUnit: 'kg',
    kcalUnit: 'kcal',
  },
  zh: {
    subject: '你的 {{month}} 训练报告',
    greeting: '你好，{{name}}：',
    intro: '这是你 {{month}} 的 Fitness Planner 训练总结。',
    sessions: '完成训练次数',
    days: '训练天数',
    sets: '记录组数',
    reps: '总次数',
    volume: '总训练容量',
    kcal: '估算消耗热量',
    streak: '当前连续训练天数',
    weight: '体重变化',
    empty: '本月还没有训练记录 —— 下次训练等你来开启。',
    footer: 'Fitness Planner 每月 1 号自动发送。',
    volumeUnit: '公斤',
    kcalUnit: '千卡',
  },
  es: {
    subject: 'Tu informe de entrenamiento de {{month}}',
    greeting: 'Hola, {{name}}:',
    intro: 'Este es tu resumen de Fitness Planner de {{month}}.',
    sessions: 'Entrenamientos completados',
    days: 'Días entrenados',
    sets: 'Series registradas',
    reps: 'Repeticiones totales',
    volume: 'Volumen levantado',
    kcal: 'Calorías estimadas',
    streak: 'Racha actual de días',
    weight: 'Cambio de peso corporal',
    empty: 'No registraste entrenamientos este mes — tu próxima sesión te espera.',
    footer: 'Enviado automáticamente el día 1 de cada mes por Fitness Planner.',
    volumeUnit: 'kg',
    kcalUnit: 'kcal',
  },
}

const LOCALES: Record<Language, string> = { en: 'en-US', zh: 'zh-CN', es: 'es-ES' }

const languageKey = (language: unknown): Language => {
  const key = String(language ?? '').toLowerCase()
  return (key in COPY ? key : 'en') as Language
}

interface Palette {
  page: string
  card: string
  border: string
  heading: string
  body: string
  muted: string
  accent: string
}

type Theme = 'dark' | 'light' | 'forest' | 'violet' | 'rose' | 'iron'

// One palette per UI theme, copied from the CSS tokens in src/index.css. Emails
// can't read CSS variables, so the report is painted with literal values — an
// account that picked rose gets a rose email, forest gets mint, and so on.
const PALETTES: Record<Theme, Palette> = {
  dark: { page: '#0f1115', card: '#171a21', border: '#3a4050', heading: '#f4f6f8', body: '#c8ccd4', muted: '#8b919c', accent: '#8fb6ff' },
  light: { page: '#faf6ef', card: '#ffffff', border: '#b8b0a8', heading: '#16130e', body: '#3d3a34', muted: '#6f675c', accent: '#b05018' },
  forest: { page: '#0c1310', card: '#151e19', border: '#3a4a3f', heading: '#f0f5f1', body: '#c5cfc8', muted: '#8a998f', accent: '#8fe3b4' },
  violet: { page: '#f8f6fc', card: '#ffffff', border: '#b8b0c8', heading: '#181322', body: '#3a3544', muted: '#6b6578', accent: '#5f45b5' },
  rose: { page: '#150e14', card: '#1f1620', border: '#4a3d4b', heading: '#f8eff4', body: '#d3c6ce', muted: '#988a94', accent: '#f78fa7' },
  // 'iron' is the stored id for the light Sakura Fields palette.
  iron: { page: '#faf8f2', card: '#fffdf8', border: '#c3a4aa', heading: '#291d21', body: '#4b3b40', muted: '#7a656b', accent: '#c0335e' },
}

// Unknown or missing themes (accounts that never picked one) use the default.
export const paletteForTheme = (theme: unknown): Palette =>
  PALETTES[String(theme ?? '').toLowerCase() as Theme] || PALETTES.dark

const escapeHtml = (value: unknown): string => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;')

const fill = (template: string, values: Record<string, string | undefined>): string =>
  template.replace(/\{\{(\w+)\}\}/g, (_match: string, key: string) => values[key] ?? '')

export const monthLabel = (yearMonth: string, language: unknown): string => {
  const locale = LOCALES[languageKey(language)]
  const date = new Date(`${yearMonth}-01T00:00:00Z`)
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric', month: 'long' }).format(date)
}

// The month summary buildMonthlyReport() in reporting.ts produces.
export interface MonthlyReport {
  yearMonth: string
  sessions: number
  trainedDays: number
  totalSets: number
  totalReps: number
  volumeKg: number
  totalMinutes: number
  kcal: number
  streak: number
  weightStart: number | null
  weightEnd: number | null
  weightDelta: number | null
  weightUnit: string
}

export interface MonthlyReportEmail {
  apiKey: string
  from: string
  to: string
  name: string
  language: unknown
  theme: unknown
  yearMonth: string
  report: MonthlyReport
}

export const sendMonthlyReport = async ({ apiKey, from, to, name, language, theme, yearMonth, report }: MonthlyReportEmail): Promise<void> => {
  const copy = COPY[languageKey(language)]
  const palette = paletteForTheme(theme)
  const month = monthLabel(yearMonth, language)
  const number = new Intl.NumberFormat(LOCALES[languageKey(language)])
  const weight = report.weightDelta === null
    ? '—'
    : `${report.weightDelta > 0 ? '+' : ''}${number.format(report.weightDelta)} ${report.weightUnit}`

  const rows: [string, string][] = [
    [copy.sessions, number.format(report.sessions)],
    [copy.days, number.format(report.trainedDays)],
    [copy.sets, number.format(report.totalSets)],
    [copy.reps, number.format(report.totalReps)],
    [copy.volume, `${number.format(report.volumeKg)} ${copy.volumeUnit}`],
    [copy.kcal, `${number.format(report.kcal)} ${copy.kcalUnit}`],
    [copy.streak, number.format(report.streak)],
    [copy.weight, weight],
  ]
  const rowsHtml = rows
    .map(([label, value]) => `<tr><td style="padding:10px 12px;border-bottom:1px solid ${palette.border};color:${palette.body};">${escapeHtml(label)}</td><td style="padding:10px 12px;border-bottom:1px solid ${palette.border};text-align:right;font-weight:700;color:${palette.accent};">${escapeHtml(value)}</td></tr>`)
    .join('')
  const note = report.sessions === 0
    ? `<p style="margin:20px 0 0;color:${palette.muted};">${escapeHtml(copy.empty)}</p>`
    : ''
  // The 4px accent rule across the top of the card is the theme's signature
  // colour; every number below it is painted in the same accent.
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:${palette.page};font-family:Arial,'Helvetica Neue',sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:${palette.card};border:1px solid ${palette.border};border-top:4px solid ${palette.accent};border-radius:16px;padding:28px;">
      <h1 style="margin:0 0 8px;font-size:22px;color:${palette.heading};">${escapeHtml(fill(copy.subject, { month }))}</h1>
      <p style="margin:0 0 20px;color:${palette.body};">${escapeHtml(fill(copy.greeting, { name }))}</p>
      <p style="margin:0 0 20px;color:${palette.muted};">${escapeHtml(fill(copy.intro, { month }))}</p>
      <table style="width:100%;border-collapse:collapse;font-size:15px;">${rowsHtml}</table>
      ${note}
      <p style="margin:24px 0 0;font-size:12px;color:${palette.muted};">${escapeHtml(copy.footer)}</p>
    </div>
  </body></html>`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to,
      subject: fill(copy.subject, { month }),
      html,
    }),
  })
  if (!res.ok) {
    throw new Error(`Resend request failed (${res.status})`)
  }
}
