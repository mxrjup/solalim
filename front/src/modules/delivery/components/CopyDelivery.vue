<script setup lang="ts">
  import { ref } from 'vue'
  import { useRouter } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { deliveryApi } from '../services/delivery.api'
  import ManagedNetworkSelect from './ManagedNetworkSelect.vue'

  // Inventory G5 and P2: a new delivery from an old one, in this network or in another one of the caller.
  const props = defineProps<{ deliveryId: number; network: NetworkResponseDto }>()
  const router = useRouter()
  const target = ref(props.network)
  const failure = ref('')
  let isCopying = false

  async function copy() {
    if (isCopying) return
    isCopying = true
    failure.value = ''
    try {
      const { id } = await deliveryApi.copy(target.value.id, props.deliveryId)
      // The copy exists: a page that does not open must not invite to make a second one.
      await router.push(`/commandes/${id}`).catch(() => {
        failure.value = "La copie est créée. Ouvrez-la depuis la page d'administration."
      })
    } catch (e) {
      failure.value = apiErrorMessage(e, "La commande n'a pas pu être copiée. Réessayez.", {
        404: "Cette commande ou ce réseau n'est plus accessible.",
        NETWORK_INACTIVE: 'Ce réseau est inactif : il ne peut pas avoir de nouvelle commande.',
      })
    } finally {
      isCopying = false
    }
  }
</script>

<template>
  <section aria-labelledby="copie-titre">
    <h2 id="copie-titre">Copier cette commande</h2>
    <p>
      La copie est une nouvelle commande, en préparation. Elle reprend le nom, la description et les
      produits enregistrés. Les quotas, les dates, le producteur et les achats ne sont pas copiés.
      Enregistrez d'abord vos changements dans les informations.
    </p>
    <ManagedNetworkSelect v-model="target" label="Réseau de la copie" />
    <p v-if="failure" role="alert" class="error">{{ failure }}</p>
    <CustomButton variant="green" @click="copy">Créer la copie</CustomButton>
  </section>
</template>

<style scoped>
  h2 {
    margin-top: 0;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
