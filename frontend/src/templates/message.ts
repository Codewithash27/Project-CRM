function tidy(value: string) {
  return value
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,!.?])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Drop a name and phone that were saved on the last lines of an older template. */
function withoutTrailingContact(value: string) {
  const lines = value.split('\n')
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop()
  const phone = lines[lines.length - 1]?.trim() ?? ''
  if (!/^\+?\d[\d\s()-]{6,}\d$/.test(phone)) return value
  lines.pop()
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop()
  const name = lines[lines.length - 1]?.trim() ?? ''
  if (name && name.length <= 40 && !/[.!?]/.test(name) && name.split(/\s+/).length <= 4) lines.pop()
  return lines.join('\n')
}

export function renderWhatsAppMessage(templateMessage: string) {
  const withoutName = templateMessage.replace(/\{name\}/gi, '')
  return tidy(withoutTrailingContact(withoutName))
}
