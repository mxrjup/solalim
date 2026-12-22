<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { deliveryApi } from '../services/delivery.api'
  import { frenchDay, type DeliveryDto, type DeliveryPageDto } from '../types'

  // Inventory G10 (managers) and P8 (producers).
  const id = Number(useRoute().params.id)
  const auth = useAuthStore()
  const network = ref<NetworkResponseDto | null>(null)
  const deliveries = ref<DeliveryPageDto | null>(null)
  const page = ref(1)
  const wantedPage = ref(1)
  const loadFailure = ref('')
  const failure = ref('')
  const done = ref('')
  const confirmDialog = ref<HTMLDialogElement>()
  const deleteButton = ref<{ $el: HTMLElement }>()
  let isDeleting = false
  let lastCall = 0

  const manages = computed(
    () =>
      !!network.value &&
      can(auth.user, 'editNetwork', id, network.value.commune?.region.code ?? null),
  )
  const produces = computed(() =>
    auth.user?.memberships.some((m) => m.networkId === id && m.roles.includes('PRODUCER')),
  )
  const mayOpen = (d: DeliveryDto) =>
    manages.value || (produces.value && d.producer?.id === auth.user?.id)

  const plural = (n: number) => `${n} commande${n > 1 ? 's' : ''}`

  async function load(wanted: number) {
    const call = ++lastCall
    wantedPage.value = wanted
    loadFailure.value = ''
    try {
      network.value ??= await networkApi.getOne(id)
      const found = await deliveryApi.list(id, ['TERMINATED'], wanted)
      // A later click on « Suivant » answers for itself.
      if (call !== lastCall) return
      // The page emptied meanwhile (orders deleted by someone else).
      if (!found.items.length && wanted > 1) return await load(1)
      deliveries.value = found
      page.value = wanted
    } catch (e) {
      if (call === lastCall)
        loadFailure.value = apiErrorMessage(e, 'Impossible de charger les archives. Réessayez.')
    }
  }
  onMounted(() => load(1))

  async function removeEmpty() {
    confirmDialog.value?.close()
    if (isDeleting) return
    isDeleting = true
    done.value = ''
    failure.value = ''
    try {
      const { deleted } = await deliveryApi.removeEmpty(id)
      done.value = deleted
        ? `${plural(deleted)} supprimée${deleted > 1 ? 's' : ''}.`
        : 'Aucune commande à supprimer.'
      await load(1)
    } catch (e) {
      failure.value = apiErrorMessage(e, "Les commandes n'ont pas pu être supprimées. Réessayez.")
    } finally {
      isDeleting = false
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/administration">Retour à l'administration</CustomButton>
    <h1>Archives des commandes</h1>
    <p v-if="network">
      <strong>{{ network.name }}</strong>, commandes terminées, la plus récente d'abord.
    </p>
    <template v-if="loadFailure">
      <p role="alert" class="error">{{ loadFailure }}</p>
      <CustomButton variant="white" @click="load(wantedPage)">Réessayer</CustomButton>
    </template>
    <p v-else-if="!deliveries" role="status">Chargement...</p>

    <template v-if="deliveries">
      <p v-if="failure" role="alert" class="error">{{ failure }}</p>
      <p role="status" class="done">{{ done }}</p>
      <p>
        {{
          deliveries.total
            ? `${plural(deliveries.total)} dans les archives.`
            : 'Aucune commande terminée.'
        }}
      </p>
      <ul v-if="deliveries.items.length" class="orders">
        <li v-for="d in deliveries.items" :key="d.id">
          <RouterLink v-if="mayOpen(d)" :to="`/commandes/${d.id}`">{{ d.name }}</RouterLink>
          <strong v-else>{{ d.name }}</strong>
          <ul class="facts">
            <li v-if="d.distributionDate">Distribution le {{ frenchDay(d.distributionDate) }}</li>
            <li>
              Producteur :
              {{ d.producer ? `${d.producer.firstName} ${d.producer.lastName}` : 'aucun' }}
            </li>
            <li v-if="!d.purchaseCount">Sans achat</li>
          </ul>
        </li>
      </ul>
      <PageSelector
        v-if="deliveries.total > deliveries.pageSize"
        :page="page"
        :has-next="page * deliveries.pageSize < deliveries.total"
        @prev="load(page - 1)"
        @next="load(page + 1)"
      />

      <template v-if="manages || produces">
        <CustomButton
          ref="deleteButton"
          variant="red"
          class="delete"
          @click="confirmDialog?.showModal()"
        >
          Supprimer les commandes sans achat
        </CustomButton>
        <dialog
          ref="confirmDialog"
          class="confirm"
          aria-labelledby="confirm-title"
          aria-describedby="confirm-text"
          @close="deleteButton?.$el.focus()"
        >
          <h2 id="confirm-title">Supprimer les commandes sans achat ?</h2>
          <p id="confirm-text">
            {{
              manages
                ? 'Toutes les commandes terminées et sans achat de ce réseau sont supprimées.'
                : 'Toutes vos commandes terminées et sans achat dans ce réseau sont supprimées.'
            }}
            Cette action est définitive.
          </p>
          <div class="actions">
            <CustomButton variant="white" @click="confirmDialog?.close()">Annuler</CustomButton>
            <CustomButton variant="red" @click="removeEmpty">Supprimer définitivement</CustomButton>
          </div>
        </dialog>
      </template>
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

  .orders {
    padding-left: var(--space-6);
  }

  .orders > li {
    margin-bottom: var(--space-4);
  }

  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--space-6);
    padding: 0;
    list-style: none;
  }

  a {
    color: var(--color-primary);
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

  .done {
    font-weight: 600;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
