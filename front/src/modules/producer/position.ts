import type { PositionDto } from './types'

// « 43.61,3.87 », as map sites copy it; then « 43,61 3,87 » or « 43,61 ; 3,87 », as people type it.
const WITH_POINTS = /^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/
const WITH_COMMAS = /^(-?\d+(?:[.,]\d+)?)(?:,?\s+|\s*;\s*)(-?\d+(?:[.,]\d+)?)$/

/** Reads the position typed by a person: a Plus Code or two GPS numbers; an empty text clears it. Undefined when it is neither. */
export function readPosition(typed: string): PositionDto | undefined {
  const text = typed.trim()
  if (!text) return { latitude: null, longitude: null }
  if (text.includes('+')) return { plusCode: text }
  const match = WITH_POINTS.exec(text) ?? WITH_COMMAS.exec(text)
  if (!match) return undefined
  const [latitude, longitude] = [match[1]!, match[2]!].map((n) => Number(n.replace(',', '.')))
  if (Math.abs(latitude!) > 90 || Math.abs(longitude!) > 180) return undefined
  return { latitude: latitude!, longitude: longitude! }
}
