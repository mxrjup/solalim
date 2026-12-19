import type { InjectionKey } from 'vue'

/** Error of each field, by field title. BaseForm fills it, ElementForm shows its own (RGAA 11.10). */
export const FIELD_ERRORS: InjectionKey<Map<string, string>> = Symbol('fieldErrors')

/**
 * Splits a form message into its sentences "Title : text." and keeps them by title.
 * The messages of the API (`apiErrorMessage`) and of the pages follow this form.
 */
export function errorsByField(message: string): Map<string, string> {
  const errors = new Map<string, string>()
  for (const sentence of message.split(/(?<=\.)\s+/)) {
    const field = /^(.+?) : /.exec(sentence)?.[1]
    if (field) errors.set(field, sentence)
  }
  return errors
}
