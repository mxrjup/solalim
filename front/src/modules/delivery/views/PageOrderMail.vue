<script setup lang="ts">
  import { nextTick, onMounted, reactive, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { deliveryApi } from '../services/delivery.api'
  import { orderMailApi, type OrderMailPreviewDto } from '../services/orderMail.api'
  import { priceText, type DeliveryDetailDto } from '../types'

  // Inventory G16: an e-mail with their purchases to the buyers of a frozen order (ADR 0009).
  const id = Number(useRoute().params.id)

  const FIELDS = [
    ['prenom', 'le prénom'],
    ['nom', 'le nom'],
    ['commande', 'le nom de la commande'],
    ['achats', 'la liste de ses achats'],
    ['total', 'le montant total'],
  ]

  const delivery = ref<DeliveryDetailDto | null>(null)
  const recipients = ref<OrderMailPreviewDto['recipients']>([])
  const form = reactive({ subject: '', body: '', userIds: [] as number[] })
  /** What was sent; the page then shows it instead of the form. */
  const sent = ref<{ subject: string; body: string; count: number; missed: number } | null>(null)
  const failure = ref('')
  const buyersError = ref('')
  const title = ref<HTMLElement>()
  const result = ref<HTMLElement>()

  const count = (n: number) => `${n} acheteur${n > 1 ? 's' : ''}`
  // The back leaves out the accounts that are not active.
  const missedText = (n: number) =>
    n > 1
      ? ` ${n} acheteurs ne reçoivent rien : leurs comptes sont désactivés.`
      : n === 1
        ? ' 1 acheteur ne reçoit rien : son compte est désactivé.'
        : ''

  async function load() {
    failure.value = ''
    try {
      const [found, preview] = await Promise.all([deliveryApi.get(id), orderMailApi.preview(id)])
      recipients.value = preview.recipients
      form.subject = preview.subject
      form.body = preview.body
      checkAll(true)
      delivery.value = found
    } catch (e) {
      failure.value = apiErrorMessage(e, "Impossible de préparer l'e-mail. Réessayez.", {
        403: 'Cette page est réservée à ceux qui gèrent le réseau.',
        404: "Cette commande n'existe pas, ou vous n'y avez pas accès.",
      })
    }
  }
  onMounted(load)

  function retry() {
    title.value?.focus()
    return load()
  }

  function checkAll(checked: boolean) {
    form.userIds = checked ? recipients.value.map((r) => r.userId) : []
  }

  async function send() {
    buyersError.value = form.userIds.length ? '' : 'Acheteurs : cochez au moins une personne.'
    if (buyersError.value) throw new Error(buyersError.value)
    const { subject, body, userIds } = form
    try {
      const answer = await orderMailApi.send(id, { subject, body, userIds })
      sent.value = {
        subject,
        body,
        count: answer.recipients,
        missed: userIds.length - answer.recipients,
      }
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, "L'e-mail n'a pas pu partir. Réessayez.", {
          WRONG_STATE: "La commande n'est plus gelée. Rechargez la page.",
          TOO_SOON:
            'Un e-mail est déjà parti pour cette commande il y a moins d’une heure. Attendez avant un nouvel envoi.',
          MAIL_DISABLED:
            "L'envoi d'e-mails n'est pas encore réglé sur ce site. Rien n'est parti. Prévenez un administrateur.",
          TEXT_TOO_LONG: 'Texte : il est trop long une fois rempli. Raccourcissez-le.',
        }),
      )
    }
    // The form is gone: the focus goes to the confirmation (RGAA 7.5, 10.7).
    await nextTick()
    result.value?.focus()
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/commandes/${id}`">Retour à la commande</CustomButton>
    <h1 ref="title" tabindex="-1">Écrire aux acheteurs</h1>

    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!delivery" role="status">Chargement...</p>

    <template v-else>
      <p>
        Commande <strong>{{ delivery.name }}</strong>. Chaque acheteur reçoit un e-mail avec ses
        propres achats.
      </p>
      <!-- Always in the page, so that screen readers announce the change of its text. -->
      <p ref="result" role="status" tabindex="-1" class="done">
        {{
          sent ? `E-mail en cours d'envoi à ${count(sent.count)}.${missedText(sent.missed)}` : ''
        }}
      </p>

      <section v-if="sent" aria-labelledby="envoye">
        <h2 id="envoye">Texte envoyé</h2>
        <p><strong>Objet :</strong> {{ sent.subject }}</p>
        <p class="text">{{ sent.body }}</p>
      </section>
      <p v-else-if="delivery.state !== 'FROZEN'">
        La commande doit être gelée : les achats ne changent plus après l'e-mail.
      </p>
      <p v-else-if="!recipients.length">Personne n'a d'achat dans cette commande.</p>

      <BaseForm
        v-else
        title="E-mail"
        :submit-label="`Envoyer à ${count(form.userIds.length)}`"
        :action="send"
      >
        <!-- The error is linked to the group (RGAA 11.10). -->
        <fieldset :aria-describedby="buyersError ? 'acheteurs-erreur' : undefined">
          <legend>Acheteurs</legend>
          <p v-if="buyersError" id="acheteurs-erreur" class="error">{{ buyersError }}</p>
          <div class="actions">
            <CustomButton variant="white" @click="checkAll(true)">Tout cocher</CustomButton>
            <CustomButton variant="white" @click="checkAll(false)">Tout décocher</CustomButton>
          </div>
          <ul>
            <li v-for="r in recipients" :key="r.userId">
              <input
                :id="`acheteur-${r.userId}`"
                v-model="form.userIds"
                type="checkbox"
                :value="r.userId"
              />
              <label :for="`acheteur-${r.userId}`"
                >{{ r.firstName }} {{ r.lastName }} ({{ priceText(r.amountCents) }} €)</label
              >
            </li>
          </ul>
        </fieldset>
        <ElementForm v-model="form.subject" title="Objet" :maxlength="150" obligatory />
        <ElementForm
          v-model="form.body"
          title="Texte"
          type="textarea"
          :maxlength="5000"
          obligatory
          class="body"
        />
        <div>
          <p>Ces mots sont remplacés pour chaque acheteur :</p>
          <ul>
            <li v-for="[field, meaning] in FIELDS" :key="field">
              <code v-text="`{{${field}}}`"></code> : {{ meaning }}
            </li>
          </ul>
          <p>
            Votre nom est ajouté à la fin du texte. Un seul envoi par heure et par commande est
            possible.
          </p>
        </div>
      </BaseForm>
    </template>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
    overflow-wrap: anywhere;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  fieldset {
    min-width: 0;
    margin: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  legend {
    font-weight: 600;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding-block: var(--space-1);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-2);
  }

  .body :deep(textarea) {
    min-height: 18rem;
  }

  .text {
    white-space: pre-wrap;
  }

  .done {
    font-weight: 600;
  }

  .done:empty {
    margin: 0;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
