<script setup lang="ts">
  import { computed, inject, useId } from 'vue'
  import { FIELD_ERRORS } from './fieldErrors'

  const props = withDefaults(
    defineProps<{
      title: string
      type?: 'text' | 'email' | 'password' | 'date' | 'file' | 'textarea'
      obligatory?: boolean
      /** Accepted file types, for type="file". */
      accept?: string
      /** Purpose of the field for the browser (RGAA 11.13), e.g. "email", "current-password". */
      autocomplete?: string
      maxlength?: number
    }>(),
    {
      type: 'text',
      obligatory: false,
      accept: undefined,
      autocomplete: undefined,
      maxlength: undefined,
    },
  )

  const model = defineModel<string>({ default: '' })
  const emit = defineEmits<{ (e: 'file-change', file: File | null): void }>()

  const inputId = useId()
  const errorId = `${inputId}-error`
  // The error of this field, sent by BaseForm: shown under the field and linked to it (RGAA 11.10).
  const errors = inject(FIELD_ERRORS, new Map<string, string>())
  // A title may add a hint in brackets: « Image (JPEG, PNG ou WebP, 5 Mo au plus) ».
  const error = computed(() => errors.get(props.title.split(' (')[0]!))

  function onFileChange(event: Event) {
    emit('file-change', (event.target as HTMLInputElement).files?.[0] ?? null)
  }
</script>

<template>
  <div class="form-element">
    <label :for="inputId"> {{ title }}<span v-if="obligatory" aria-hidden="true"> *</span> </label>
    <input
      v-if="type === 'file'"
      :id="inputId"
      type="file"
      :accept="accept"
      :required="obligatory"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error ? errorId : undefined"
      @change="onFileChange"
    />
    <textarea
      v-else-if="type === 'textarea'"
      :id="inputId"
      v-model="model"
      rows="4"
      :maxlength="maxlength"
      :required="obligatory"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error ? errorId : undefined"
    ></textarea>
    <input
      v-else
      :id="inputId"
      v-model="model"
      :maxlength="maxlength"
      :type="type"
      :required="obligatory"
      :autocomplete="autocomplete"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error ? errorId : undefined"
    />
    <p v-if="error" :id="errorId" class="field-error">{{ error }}</p>
  </div>
</template>

<style scoped>
  .form-element {
    margin-bottom: 1rem;
    display: flex;
    flex-direction: column;
  }

  input,
  textarea {
    padding: 0.5rem;
    font-family: inherit;
    font-size: 1rem;
    border: 1px solid var(--color-border);
    border-radius: 12px;
  }

  .field-error {
    margin: 0.2rem 0 0;
    padding-left: 0.3rem;
    color: #c00000;
    font-weight: 600;
  }

  label {
    margin-bottom: 0.2rem;
    padding-left: 0.3rem;
    font-weight: bold;
  }
</style>
