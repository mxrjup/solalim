<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import RichTextEditor from '@/modules/form/RichTextEditor.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { squareImage } from '@/modules/delivery/squareImage'
  import { readPosition } from '../position'
  import { mayEditProducer } from '../rights'
  import { producerApi } from '../services/producer.api'
  import type { ProducerDto } from '../types'

  // Inventory P6 (my presentation) and G17 (a manager writes the one of a producer of the network).
  const id = Number(useRoute().params.id)
  const router = useRouter()
  const auth = useAuthStore()

  // Null until the profile is read: an empty form after a failed load would erase the text.
  const producer = ref<ProducerDto | null>(null)
  const failure = ref('')
  const missing = ref(false)
  const title = ref<HTMLElement>()
  const description = ref('')
  const position = ref('')
  const picture = ref<File | null>(null)

  const positionOf = (p: ProducerDto) =>
    p.latitude === null || p.longitude === null ? '' : `${p.latitude}, ${p.longitude}`

  async function load() {
    failure.value = ''
    try {
      const found = await producerApi.get(id)
      if (!mayEditProducer(auth.user, found)) return await router.replace('/interdit')
      description.value = found.description
      position.value = positionOf(found)
      producer.value = found
    } catch (e) {
      missing.value = isNotFound(e)
      failure.value = apiErrorMessage(e, 'Impossible de charger la fiche. Réessayez.', {
        404: "Ce producteur n'existe pas, ou vous n'avez pas accès à sa fiche.",
      })
    }
  }
  onMounted(load)

  /** The button goes away during the call: the focus goes to the title (RGAA 12.8). */
  function retry() {
    title.value?.focus()
    return load()
  }

  async function save() {
    // Sent only when it changed: the position in the field is the text of two numbers.
    const place = position.value === positionOf(producer.value!) ? {} : readPosition(position.value)
    if (!place)
      throw new Error(
        'Position : un code Plus (8FW4V75V+8Q) ou deux nombres (43.6119, 3.8772) attendus.',
      )
    // The picture is read first: a file the browser cannot read must not leave a profile half saved.
    const image = picture.value && (await squareImage(picture.value).catch(() => null))
    if (picture.value && !image)
      throw new Error("Image : ce fichier n'est pas une image lisible. Choisissez-en une autre.")
    const RIGHTS = "Vous n'avez pas le droit de modifier cette fiche, ou elle n'existe plus."
    try {
      // Kept: after a failed image, the next « Enregistrer » compares the position with what is saved now.
      producer.value = await producerApi.update(id, { description: description.value, ...place })
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, "La fiche n'a pas pu être enregistrée. Réessayez.", {
          404: RIGHTS,
          413: 'Description : 20 000 caractères au plus, mise en forme comprise.',
        }),
      )
    }
    if (image) {
      try {
        await producerApi.setImage(id, image)
      } catch (e) {
        throw new Error(
          `La fiche est enregistrée, mais pas son image. ${apiErrorMessage(e, 'Réessayez.', { 404: RIGHTS })}`,
        )
      }
    }
    await router.push(`/producteurs/${id}`)
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/producteurs/${id}`">Retour à la fiche</CustomButton>
    <h1 ref="title" tabindex="-1">Modifier une fiche de producteur</h1>
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton v-if="!missing" variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!producer" role="status">Chargement...</p>

    <template v-else>
      <p>
        Tout le monde peut lire cette fiche : le nom, le texte, l'image et la position. La position
        place le producteur sur la carte. Laissez-la vide pour ne pas la montrer.
      </p>
      <BaseForm
        :title="`Fiche de ${producer.firstName} ${producer.lastName}`"
        submit-label="Enregistrer"
        :action="save"
      >
        <RichTextEditor v-model="description" title="Description" />
        <ElementForm
          title="Image (facultatif, JPEG, PNG ou WebP, remplace l'image actuelle)"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          @file-change="picture = $event"
        />
        <ElementForm
          v-model="position"
          title="Position (facultatif, code Plus 8FW4V75V+8Q ou GPS 43.6119, 3.8772)"
        />
      </BaseForm>
    </template>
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

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
