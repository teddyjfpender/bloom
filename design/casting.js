// Names of everything the studio can load from the shipped game.
import { themes } from '../afterglow/themes.js'
export const gameThemes = themes
export const casting = themes.flatMap(t => [{ id: `${t.id}/hero`, era: t.era, kind: -1, label: `${t.name} ranger` },
  ...t.mob.map((name, kind) => ({ id: `${t.id}/${name.toLowerCase()}`, era: t.era, kind, label: `${t.name} ${name}` }))])
export const mapNames = themes.map(t => t.id)
