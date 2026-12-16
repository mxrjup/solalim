import { describe, expect, it } from 'vitest'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { apiErrorMessage } from '../axios'

const msg = (status: number, message?: string | string[]) =>
  apiErrorMessage(axiosError(status, message), 'Repli.')

describe('apiErrorMessage', () => {
  it('translates each invalid field of a 400', () => {
    expect(
      msg(400, [
        'name should not be empty',
        'description must be shorter than or equal to 2000 characters',
        'location must be a string',
        'property foo should not exist',
      ]),
    ).toBe(
      'Nom : champ obligatoire. Description : 2000 caractères au plus. Lieu : texte attendu. foo : champ non prévu.',
    )
    expect(msg(400, 'The image must be a JPEG, PNG or WebP file')).toBe(
      "L'image doit être un fichier JPEG, PNG ou WebP.",
    )
    expect(msg(400, 'File is required')).toBe('Image : champ obligatoire.')
    expect(msg(400, 'property constructor should not exist')).toBe('constructor : champ non prévu.')
  })

  it('shows one message per field, the most useful first', () => {
    // What class-validator sends for a missing name.
    expect(
      msg(400, [
        'name must be shorter than or equal to 100 characters',
        'name should not be empty',
        'name must be a string',
        'location must be a string',
      ]),
    ).toBe('Nom : champ obligatoire. Lieu : texte attendu.')
  })

  it('never shows an unknown English 400 message', () => {
    expect(msg(400, ['name should not be empty', 'Expected an integer between 1 and 10'])).toBe(
      'Certaines données sont invalides. Vérifiez le formulaire.',
    )
    expect(msg(400)).toBe('Certaines données sont invalides. Vérifiez le formulaire.')
  })

  it.each([
    [401, 'Vous devez vous connecter.'],
    [403, "Vous n'avez pas le droit de faire cette action."],
    [404, 'Élément introuvable.'],
    [409, 'Cet élément existe déjà.'],
    [413, "L'image est trop lourde : 5 Mo au plus."],
    [429, "Trop d'essais. Attendez un peu, puis réessayez."],
    [502, 'Le service est indisponible. Réessayez dans quelques minutes.'],
    [503, 'Le service est indisponible. Réessayez dans quelques minutes.'],
    [504, 'Le service est indisponible. Réessayez dans quelques minutes.'],
    [500, 'Repli.'],
  ])('gives a French message for %i, never the API text', (status, text) => {
    expect(msg(status, 'Some English text')).toBe(text)
  })

  it('prefers the caller message for a status', () => {
    expect(
      apiErrorMessage(axiosError(409), 'Repli.', { 409: 'Un réseau porte déjà ce nom.' }),
    ).toBe('Un réseau porte déjà ce nom.')
  })

  it('says the server does not answer on a network error', () => {
    const error = Object.assign(new Error('Network Error'), { isAxiosError: true })
    expect(apiErrorMessage(error, 'Repli.')).toBe(
      'Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.',
    )
  })

  it('uses the fallback for a non-API error', () => {
    expect(apiErrorMessage(new Error('boom'), 'Repli.')).toBe('Repli.')
  })
})
