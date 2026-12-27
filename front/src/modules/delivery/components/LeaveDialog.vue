<script setup lang="ts">
  import { onMounted, onUnmounted, ref } from 'vue'
  import { onBeforeRouteLeave } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { useAuthStore } from '@/modules/auth/store'

  /** Asks before typed purchases are lost: on a link, on « back », on a reload, or when the page asks. */
  const props = defineProps<{ hasChanges: () => boolean }>()

  const auth = useAuthStore()
  const dialog = ref<HTMLDialogElement>()
  /** What waits for the answer, and the id of the button that asked for it. */
  let pending: { answer: (leave: boolean) => void; button?: string } | null = null

  /** True when nothing would be lost, or when the person accepts to lose it. */
  function mayLeave(button?: string): Promise<boolean> {
    if (!props.hasChanges()) return Promise.resolve(true)
    pending?.answer(false)
    return new Promise((answer) => {
      pending = { answer, button }
      if (!dialog.value!.open) dialog.value!.showModal()
    })
  }
  defineExpose({ mayLeave })

  function leave() {
    const asked = pending
    pending = null
    dialog.value?.close()
    asked?.answer(true)
  }

  /** « Continuer la saisie » or Escape: the focus goes back to the button (RGAA 7.3); the browser does it for a link. */
  function onClose() {
    const asked = pending
    pending = null
    if (asked?.button) document.getElementById(asked.button)?.focus()
    asked?.answer(false)
  }

  // Signed out: nothing can be saved any more, so there is nothing to ask.
  onBeforeRouteLeave(() => !auth.user || mayLeave())

  // A reload or a closed tab: only the browser can ask, with its own words.
  function onUnload(event: BeforeUnloadEvent) {
    if (props.hasChanges()) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', onUnload))
  onUnmounted(() => {
    window.removeEventListener('beforeunload', onUnload)
    // The form is gone with its question: the navigation goes on.
    pending?.answer(true)
  })
</script>

<template>
  <dialog
    ref="dialog"
    class="confirm"
    aria-labelledby="confirm-title"
    aria-describedby="confirm-text"
    @close="onClose"
  >
    <h2 id="confirm-title">Abandonner les changements ?</h2>
    <p id="confirm-text"><slot /></p>
    <div class="actions">
      <CustomButton variant="white" @click="dialog?.close()">Continuer la saisie</CustomButton>
      <CustomButton variant="red" @click="leave">Abandonner les changements</CustomButton>
    </div>
  </dialog>
</template>

<style scoped>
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
</style>
