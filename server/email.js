// Monthly report email. Resend is called straight from the Worker with a
// secret API key; the sender domain is also a secret/config value so neither
// ends up in the client bundle or version control.

const COPY = {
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

const LOCALES = { en: 'en-US', zh: 'zh-CN', es: 'es-ES' }

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;')

const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_match, key) => values[key] ?? '')

export const monthLabel = (yearMonth, language) => {
  const locale = LOCALES[language] || LOCALES.en
  const date = new Date(`${yearMonth}-01T00:00:00Z`)
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric', month: 'long' }).format(date)
}

export const sendMonthlyReport = async ({ apiKey, from, to, name, language, yearMonth, report }) => {
  const copy = COPY[language] || COPY.en
  const month = monthLabel(yearMonth, language)
  const number = new Intl.NumberFormat(LOCALES[language] || LOCALES.en)
  const weight = report.weightDelta === null
    ? '—'
    : `${report.weightDelta > 0 ? '+' : ''}${number.format(report.weightDelta)} ${report.weightUnit}`

  const rows = [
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
    .map(([label, value]) => `<tr><td style="padding:10px 12px;border-bottom:1px solid #e7e9ee;color:#394052;">${escapeHtml(label)}</td><td style="padding:10px 12px;border-bottom:1px solid #e7e9ee;text-align:right;font-weight:700;color:#141824;">${escapeHtml(value)}</td></tr>`)
    .join('')
  const note = report.sessions === 0
    ? `<p style="margin:20px 0 0;color:#5a6272;">${escapeHtml(copy.empty)}</p>`
    : ''
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f9;font-family:Arial,'Helvetica Neue',sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e7e9ee;border-radius:16px;padding:28px;">
      <h1 style="margin:0 0 8px;font-size:22px;color:#141824;">${escapeHtml(fill(copy.subject, { month }))}</h1>
      <p style="margin:0 0 20px;color:#394052;">${escapeHtml(fill(copy.greeting, { name }))}</p>
      <p style="margin:0 0 20px;color:#5a6272;">${escapeHtml(fill(copy.intro, { month }))}</p>
      <table style="width:100%;border-collapse:collapse;font-size:15px;">${rowsHtml}</table>
      ${note}
      <p style="margin:24px 0 0;font-size:12px;color:#8b91a0;">${escapeHtml(copy.footer)}</p>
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
