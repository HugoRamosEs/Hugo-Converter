type Values = Record<string, string | number>

/** Replaces "{name}" marks with their values. */
export const fill = (template: string, values: Values): string => template.replace(/\{(\w+)\}/g, (mark, name: string) => String(values[name] ?? mark))

/** Picks the singular or plural form and writes the count in it. */
export const plural = (forms: { one: string; other: string }, count: number): string => fill(count === 1 ? forms.one : forms.other, { count })
