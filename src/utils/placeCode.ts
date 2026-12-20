// Three capitals for a place, the way a departures board shortens it: "Kraków" → "KRA", "Łódź" → "LOD".
export function placeCode(name: string): string {
  const plain = name
    .replace(/[łŁ]/g, (ch) => (ch === 'ł' ? 'l' : 'L'))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  return (plain.match(/[a-z]/gi) ?? []).slice(0, 3).join('').toUpperCase()
}
