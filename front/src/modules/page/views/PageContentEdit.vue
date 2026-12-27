<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import RichTextEditor from '@/modules/form/RichTextEditor.vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { pageApi } from '../services/page.api'
  import { slugOf } from '../slug'
  import { HOME_SLUG, LEGAL_SLUG } from '../types'

  // One page for /nouvelle-page (create) and /pages/:slug/modifier (edit, or write a page the site links to).
  const router = useRouter()
  const param = useRoute().params.slug
  const slug = param ? String(param) : null
  const DEFAULT_TITLES: Record<string, string> = {
    [HOME_SLUG]: 'Bienvenue !',
    [LEGAL_SLUG]: 'Mentions légales',
  }

  // A new page with one of these titles would replace a text of the site for every visitor (#440).
  const RESERVED = new Map([
    // One sentence: the field shows the first one only.
    [
      HOME_SLUG,
      "Titre : réservé à l'accueil, utilisez « Modifier le texte d'accueil » dans « Pages d'information ».",
    ],
    [
      LEGAL_SLUG,
      "Titre : réservé, utilisez « Modifier les mentions légales » dans « Pages d'information ».",
    ],
  ])

  const title = ref('')
  const body = ref('')
  const exists = ref(false)
  // False until the text is read: an empty form after a failed load would erase the page.
  const loaded = ref(slug === null)
  const failure = ref('')
  const confirmDialog = ref<HTMLDialogElement>()
  const deleteButton = ref<{ $el: HTMLElement }>()

  onMounted(async () => {
    if (slug === null) return
    try {
      const page = await pageApi.get(slug)
      title.value = page.title
      body.value = page.body
      exists.value = true
      loaded.value = true
    } catch (e) {
      if (isNotFound(e)) {
        title.value = DEFAULT_TITLES[slug] ?? ''
        loaded.value = true
      } else failure.value = apiErrorMessage(e, 'Impossible de charger la page. Réessayez.')
    }
  })

  async function save() {
    // An empty text would hide the default text of the home page, and publish a blank page.
    const text = new DOMParser().parseFromString(body.value, 'text/html').body.textContent
    if (!text?.trim()) throw new Error('Texte : champ obligatoire.')
    const target = slug ?? slugOf(title.value)
    if (!target) throw new Error('Titre : il doit contenir au moins une lettre ou un chiffre.')
    if (slug === null && RESERVED.has(target)) throw new Error(RESERVED.get(target))
    try {
      // The API replaces a page without a word: a new page must not erase another one.
      // shortcut: two admins creating the same title at once still collide; add a create-only route if it happens.
      if (slug === null && (await isTaken(target)))
        throw new Error('Titre : une page a déjà ce titre ou un titre très proche.')
      await pageApi.save(target, { title: title.value, body: body.value })
    } catch (e) {
      throw new Error(
        e instanceof Error && !('isAxiosError' in e)
          ? e.message
          : apiErrorMessage(e, "La page n'a pas pu être enregistrée. Réessayez.", {
              413: 'Texte : 20 000 caractères au plus, mise en forme comprise.',
            }),
      )
    }
    // Not `/` for the home text: someone signed in sees their networks there.
    await router.push(`/pages/${target}`)
  }

  async function isTaken(target: string) {
    try {
      await pageApi.get(target)
      return true
    } catch (e) {
      if (isNotFound(e)) return false
      throw e
    }
  }

  async function remove() {
    confirmDialog.value?.close()
    failure.value = ''
    try {
      await pageApi.remove(slug!)
      await router.push('/pages')
    } catch (e) {
      failure.value = apiErrorMessage(e, "La page n'a pas pu être supprimée. Réessayez.")
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/pages">Retour aux pages d'information</CustomButton>
    <h1>{{ slug === null ? 'Créer une page' : 'Modifier une page' }}</h1>
    <p v-if="slug === HOME_SLUG">Ce texte s'affiche sur la page d'accueil, à côté de l'image.</p>
    <p v-if="failure" role="alert" class="error">{{ failure }}</p>
    <p v-else-if="!loaded" role="status">Chargement...</p>

    <BaseForm v-if="loaded" title="Contenu de la page" submit-label="Enregistrer" :action="save">
      <ElementForm v-model="title" title="Titre" obligatory />
      <RichTextEditor v-model="body" title="Texte" obligatory />
    </BaseForm>

    <CustomButton
      v-if="exists"
      ref="deleteButton"
      variant="red"
      class="delete"
      @click="confirmDialog?.showModal()"
    >
      Supprimer la page
    </CustomButton>

    <dialog
      ref="confirmDialog"
      class="confirm"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      @close="deleteButton?.$el.focus()"
    >
      <h2 id="confirm-title">Supprimer la page « {{ title }} » ?</h2>
      <p id="confirm-text">
        Cette action est définitive.
        <template v-if="slug === HOME_SLUG">
          L'accueil affichera de nouveau le texte d'origine.
        </template>
      </p>
      <div class="actions">
        <CustomButton variant="white" @click="confirmDialog?.close()">Annuler</CustomButton>
        <CustomButton variant="red" @click="remove">Supprimer définitivement</CustomButton>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .delete {
    margin-top: var(--space-6);
  }

  .confirm {
    border: none;
    border-radius: 1rem;
    padding: 1.5rem;
    max-width: min(32rem, 100% - 2rem);
  }

  .confirm::backdrop {
    background: rgba(0, 0, 0, 0.5);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
