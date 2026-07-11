// Shared section metadata used across views.
export const SECTIONS = [
  { key: 'main', label: 'Main (A–Z)' },
  { key: 'best', label: 'Greatest Albums' },
  { key: 'classical', label: 'Classical' },
]

export const sectionLabel = (key) =>
  (SECTIONS.find((s) => s.key === key) || {}).label || key
