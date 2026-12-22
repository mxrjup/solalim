<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { journalApi } from '../services/journal.api'
  import type { JournalEntryDto } from '../types'

  // Actions written by the back (ADR 0005, section 8). An unknown action is shown as it is.
  const ACTIONS: Record<string, string> = {
    LOGIN_OK: 'Connexion',
    LOGIN_FAILED: 'Connexion refusée',
    LOGOUT: 'Déconnexion',
    PASSWORD_CHANGED: 'Mot de passe changé',
    PASSWORD_RESET_BY_LINK: 'Mot de passe changé par lien',
    USER_CREATED: 'Compte créé',
    USER_REGISTERED: 'Inscription',
    USER_UPDATED: 'Compte modifié',
    USER_DEACTIVATED: 'Compte désactivé',
    USER_ACTIVATED: 'Compte réactivé',
    USER_PASSWORD_RESET: 'Mot de passe remis à zéro',
    USER_DELETED: 'Compte supprimé',
    IMPERSONATION_STARTED: 'Session de support ouverte',
    IMPERSONATION_ENDED: 'Session de support fermée',
    NETWORK_CREATED: 'Réseau créé',
    NETWORK_UPDATED: 'Réseau modifié',
    NETWORK_DELETED: 'Réseau supprimé',
    MEMBERSHIP_UPDATED: 'Adhésion modifiée',
    SUBGROUP_CREATED: 'Sous-groupe créé',
    SUBGROUP_UPDATED: 'Sous-groupe modifié',
    SUBGROUP_DELETED: 'Sous-groupe supprimé',
    DELIVERY_CREATED: 'Commande créée',
    DELIVERY_UPDATED: 'Commande modifiée',
    PRODUCTS_UPDATED: "Produits d'une commande modifiés",
    DELIVERY_STATE_CHANGED: "État d'une commande changé",
    DELIVERY_DELETED: 'Commande supprimée',
    PURCHASES_UPDATED: "Achats d'un membre modifiés",
    PURCHASE_REDUCED: "Achat d'un membre réduit par un quota",
    EXPORT_DOWNLOADED: 'Fichier téléchargé',
    PRODUCER_PROFILE_UPDATED: "Fiche d'un producteur modifiée",
    INVOICE_MAIL_QUEUED: "E-mail aux acheteurs d'une commande",
    MESSAGE_CREATED: 'Message publié',
    MESSAGE_UPDATED: 'Message modifié',
    MESSAGE_DELETED: 'Message supprimé',
    PAGE_SAVED: 'Page enregistrée',
    PAGE_DELETED: 'Page supprimée',
    REGION_OPENED: 'Région ouverte',
    REGION_CLOSED: 'Région fermée',
    REGION_ADMIN_ADDED: 'Admin régional ajouté',
    REGION_ADMIN_REMOVED: 'Admin régional retiré',
  }

  const entries = ref<JournalEntryDto[]>([])
  const isLoading = ref(true)
  const error = ref('')

  const day = (iso: string) =>
    new Date(iso).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Paris',
    })
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Paris',
    })

  // Days and hours of Paris, whatever the browser's zone: the service is French.
  // Grouped by day, as in the current application (inventory A7). The back sends the newest first.
  const days = computed(() => {
    const groups: { day: string; entries: JournalEntryDto[] }[] = []
    for (const entry of entries.value) {
      const label = day(entry.createdAt)
      const last = groups[groups.length - 1]
      if (last?.day === label) last.entries.push(entry)
      else groups.push({ day: label, entries: [entry] })
    }
    return groups
  })

  /** Link of the target; null when the page does not exist (a deleted item still has its id). */
  function targetLink(entry: JournalEntryDto): string | null {
    if (entry.targetId === null || entry.action.endsWith('_DELETED')) return null
    if (entry.targetType === 'Network') return `/network/${entry.targetId}`
    if (entry.targetType === 'User')
      return entry.action === 'PRODUCER_PROFILE_UPDATED'
        ? `/producteurs/${entry.targetId}`
        : `/comptes/${entry.targetId}`
    if (entry.targetType === 'Delivery') return `/commandes/${entry.targetId}`
    return null
  }

  function targetText(entry: JournalEntryDto): string {
    const kind =
      {
        Network: 'réseau',
        User: entry.action === 'PRODUCER_PROFILE_UPDATED' ? 'producteur' : 'compte',
        NetworkSubgroup: 'sous-groupe',
        ContentPage: 'page',
        Delivery: 'commande',
      }[entry.targetType ?? ''] ?? entry.targetType
    return `${kind} n° ${entry.targetId}`
  }

  // What the back writes in `details`: file names and field names only, never a name of a person.
  const FILES: Record<string, string> = {
    'summary.xlsx': 'récapitulatif Excel',
    'summary.pdf': 'récapitulatif PDF',
    'cards.pdf': 'cartes PDF',
    'crosstab.pdf': 'tableau croisé PDF',
  }
  const FIELDS: Record<string, string> = {
    description: 'texte',
    position: 'position',
    image: 'image',
  }

  /** « (récapitulatif Excel) » or « (texte, position) », or '' when the action has no detail to show. */
  function detailText(entry: JournalEntryDto): string {
    const details = (entry.details ?? {}) as { file?: unknown; changed?: unknown }
    if (entry.action === 'EXPORT_DOWNLOADED' && typeof details.file === 'string')
      return ` (${FILES[details.file] ?? details.file})`
    if (entry.action === 'PRODUCER_PROFILE_UPDATED' && Array.isArray(details.changed))
      return ` (${details.changed.map((f) => FIELDS[String(f)] ?? String(f)).join(', ')})`
    return ''
  }

  onMounted(async () => {
    try {
      entries.value = await journalApi.latest()
    } catch {
      error.value = 'Erreur lors du chargement du journal.'
    } finally {
      isLoading.value = false
    }
  })
</script>

<template>
  <div class="content">
    <h1>Journal des actions</h1>
    <p>Les 1024 dernières actions, la plus récente d'abord.</p>
    <p role="status">
      {{
        isLoading
          ? 'Chargement...'
          : error
            ? ''
            : entries.length
              ? `${entries.length} action${entries.length > 1 ? 's' : ''}`
              : 'Aucune action'
      }}
    </p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <section v-for="group in days" :key="group.day">
      <h2>{{ group.day }}</h2>
      <ul>
        <li v-for="entry in group.entries" :key="entry.id">
          <time :datetime="entry.createdAt">{{ time(entry.createdAt) }}</time>,
          {{ ACTIONS[entry.action] ?? entry.action
          }}<template v-if="entry.targetId !== null"
            >&nbsp;:
            <RouterLink v-if="targetLink(entry)" :to="targetLink(entry)!">{{
              targetText(entry)
            }}</RouterLink>
            <template v-else>{{ targetText(entry) }}</template>{{ detailText(entry) }}</template
          >. Auteur :
          <RouterLink v-if="entry.author" :to="`/comptes/${entry.author.id}`"
            >{{ entry.author.firstName }} {{ entry.author.lastName }}</RouterLink
          >
          <template v-else>compte supprimé ou inconnu</template>.
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
  .content {
    max-width: 60rem;
    margin: 0 auto;
    padding: var(--space-4);
  }

  h2::first-letter {
    text-transform: uppercase;
  }

  ul {
    padding-left: var(--space-4);
  }

  li {
    margin-bottom: var(--space-1);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
