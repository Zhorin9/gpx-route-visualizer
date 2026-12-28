const CHURCH = /^(?:(?:rzymskokatolick\S+|ewangelick\S+|parafialn\S+|filialn\S+|zabytkow\S+|drewnian\S+)\s+)*(?:kościół|cerkiew|parafia|sanktuarium)(?=\s)/i
const UNDER = /^(.*?)\s*(?:pw\.|p\.\s?w\.|\bpw\b|pod wezwaniem)\s*/i
const SAINT = /^(św\.|śś\.|świętej|świętego|świętych|święt\S+)/i
// "Kościół Mariacki" is a name as it stands; "Kościół Chrystusa Króla" says whose it is.
const DESCRIBES = /(ski|cki|owy|ny|wy|ska|cka|owa|na|wa)$/i
const SHIP = /dar (pomorza|młodzieży)/i

const TOWN = /\s+we?\s+\p{Lu}[\p{L}-]+$/u
// The Holy Trinity, Family, Cross and Spirit are no saints.
const A_SAINT = /(?<!\p{L})święt(?:ego|ej)\s+(?!trójc|rodzin|krzyż|duch)/giu

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pl') + text.slice(1)
const saint = (text: string) => capital(text.replace(A_SAINT, 'św. '))

// As one would say it: "Kościół pw. Chrystusa Króla" is "Chrystusa Króla".
export function shortName(name: string): string {
  const full = name.replace(/\s+/g, ' ').trim()
  const ship = SHIP.exec(full)
  if (ship) return ship[0]
  const text = full.replace(/\s*\([^)]*\)$/, '')
  const under = UNDER.exec(text)
  if (under) {
    const whose = text.slice(under[0].length).replace(TOWN, '')
    if (!whose) return capital(text)
    return saint(!under[1] || CHURCH.test(`${under[1]} `) ? whose : `${under[1]} ${whose}`)
  }
  const church = CHURCH.exec(text)
  if (!church) return capital(text)
  const rest = text.slice(church[0].length).trim().replace(/^(?:(?:rzymskokatolicki|parafialny|filialny|garnizonowy)\s+)+/i, '')
  const [first, second] = rest.split(' ')
  return SAINT.test(rest) || (second && /^\p{Lu}/u.test(first) && !DESCRIBES.test(first)) ? saint(rest.replace(TOWN, '')) : capital(text)
}
