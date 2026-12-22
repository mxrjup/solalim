<script setup lang="ts">
  import { computed, inject, ref, useId, watch } from 'vue'
  import { EditorContent, useEditor } from '@tiptap/vue-3'
  import StarterKit from '@tiptap/starter-kit'
  import { FIELD_ERRORS } from './fieldErrors'
  import { hrefOf, isKeptHref } from './href'

  // Rich text field (ADR 0008, section 9). Load it only from an editing page: Tiptap is heavy.
  const props = defineProps<{ title: string; obligatory?: boolean }>()
  const model = defineModel<string>({ default: '' })

  const id = useId()
  const errors = inject(FIELD_ERRORS, new Map<string, string>())
  const error = computed(() => errors.get(props.title))
  const describedBy = computed(() => `${id}-help${error.value ? ` ${id}-error` : ''}`)

  // Same tags as the cleaning of the back (back/src/common/rich-text.ts).
  const editor = useEditor({
    content: model.value,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        horizontalRule: false,
        link: {
          openOnClick: false,
          defaultProtocol: 'https',
          isAllowedUri: (url, { defaultValidate }) => defaultValidate(url) && isKeptHref(url),
        },
      }),
    ],
    // No typing shortcuts: « 2026. Bilan » would become a list, and the back drops its first number.
    enableInputRules: false,
    editorProps: {
      attributes: () => ({
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': `${id}-label`,
        'aria-describedby': describedBy.value,
        ...(props.obligatory && { 'aria-required': 'true' }),
        ...(error.value && { 'aria-invalid': 'true' }),
        class: 'rich-text-input',
      }),
      // Tab leaves the field, also in a list: no keyboard trap (RGAA 12.9).
      handleDOMEvents: { keydown: (_view, event) => event.key === 'Tab' },
    },
    onUpdate: ({ editor }) => (model.value = editor.isEmpty ? '' : editor.getHTML()),
  })

  // The attributes above are read again when the error comes or goes.
  watch(error, () => editor.value?.view.setProps({}))

  const chain = () => editor.value!.chain().focus()
  const TOOLS = [
    { label: 'Gras', on: () => isActive('bold'), run: () => chain().toggleBold().run() },
    { label: 'Italique', on: () => isActive('italic'), run: () => chain().toggleItalic().run() },
    {
      label: 'Souligné',
      on: () => isActive('underline'),
      run: () => chain().toggleUnderline().run(),
    },
    { label: 'Barré', on: () => isActive('strike'), run: () => chain().toggleStrike().run() },
    {
      label: 'Titre',
      on: () => isActive('heading', { level: 2 }),
      run: () => chain().toggleHeading({ level: 2 }).run(),
    },
    {
      label: 'Sous-titre',
      on: () => isActive('heading', { level: 3 }),
      run: () => chain().toggleHeading({ level: 3 }).run(),
    },
    {
      label: 'Liste à puces',
      on: () => isActive('bulletList'),
      run: () => chain().toggleBulletList().run(),
    },
    {
      label: 'Liste numérotée',
      on: () => isActive('orderedList'),
      run: () => chain().toggleOrderedList().run(),
    },
    {
      label: 'Citation',
      on: () => isActive('blockquote'),
      run: () => chain().toggleBlockquote().run(),
    },
  ]
  const isActive = (name: string, attributes?: object) =>
    editor.value?.isActive(name, attributes) ?? false

  // Link: a field under the toolbar, open on demand.
  const linkOpen = ref(false)
  const linkUrl = ref('')
  const linkError = ref('')
  const linkField = ref<HTMLInputElement>()

  function openLink() {
    linkUrl.value = (editor.value?.getAttributes('link').href as string | undefined) ?? ''
    linkError.value = ''
    linkOpen.value = !linkOpen.value
  }
  watch(linkField, (field) => field?.focus())

  function closeLink() {
    linkOpen.value = false
    editor.value?.commands.focus()
  }

  /** An empty address removes the link. */
  function applyLink() {
    const url = linkUrl.value.trim()
    const href = hrefOf(url)
    if (url && !href) {
      linkError.value = "Cette adresse n'est pas valide. Exemple : https://www.civam.org"
      return
    }
    const link = chain().extendMarkRange('link')
    if (!url) link.unsetLink().run()
    else if (editor.value!.state.selection.empty && !isActive('link'))
      // No selected text: the address itself is the text of the link.
      chain()
        .insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href } }] })
        .run()
    else link.setLink({ href: href! }).run()
    linkOpen.value = false
  }
</script>

<template>
  <div class="form-element">
    <span :id="`${id}-label`" class="label" @click="editor?.commands.focus()"
      >{{ title }}<span v-if="obligatory" aria-hidden="true"> *</span></span
    >
    <p :id="`${id}-help`" class="hint">
      20 000 caractères au plus, mise en forme comprise. Pour mettre en forme, sélectionnez du
      texte, puis cliquez sur un bouton.
    </p>
    <div role="group" :aria-label="`Mise en forme : ${title}`" class="toolbar">
      <button
        v-for="tool in TOOLS"
        :key="tool.label"
        type="button"
        :aria-pressed="tool.on()"
        @click="tool.run"
      >
        {{ tool.label }}
      </button>
      <button
        type="button"
        :aria-expanded="linkOpen"
        :aria-controls="linkOpen ? `${id}-link-panel` : undefined"
        :class="{ on: isActive('link') }"
        @click="openLink"
      >
        Lien
      </button>
      <button type="button" @click="chain().undo().run()">Annuler la frappe</button>
      <button type="button" @click="chain().redo().run()">Rétablir</button>
    </div>
    <div v-if="linkOpen" :id="`${id}-link-panel`" class="link" @keydown.esc="closeLink">
      <label :for="`${id}-link`">Adresse du lien (vide pour retirer le lien)</label>
      <!-- Enter applies the link; it must not send the whole form. -->
      <input
        :id="`${id}-link`"
        ref="linkField"
        v-model="linkUrl"
        type="text"
        autocomplete="off"
        :aria-invalid="linkError ? true : undefined"
        :aria-describedby="linkError ? `${id}-link-error` : undefined"
        @keydown.enter.prevent="applyLink"
      />
      <button type="button" @click="applyLink">Appliquer le lien</button>
      <p v-if="linkError" :id="`${id}-link-error`" role="alert" class="field-error">
        {{ linkError }}
      </p>
    </div>
    <EditorContent :editor="editor" />
    <p v-if="error" :id="`${id}-error`" class="field-error">{{ error }}</p>
  </div>
</template>

<style scoped>
  .label,
  .link label {
    font-weight: bold;
  }

  .hint {
    margin: var(--space-1) 0 var(--space-2);
    font-size: var(--font-size-sm);
  }

  .toolbar,
  .link {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin-bottom: var(--space-2);
  }

  button {
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  /* Pressed: colours and an underline, never the colour alone (RGAA 3.1). */
  button[aria-pressed='true'],
  button.on {
    background: var(--color-primary);
    color: var(--color-text-inverse);
    text-decoration: underline;
  }

  .link input {
    flex: 1 1 14rem;
    min-width: 0;
    padding: var(--space-2);
    font: inherit;
  }

  :deep(.rich-text-input) {
    min-height: 12rem;
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .field-error {
    margin: var(--space-1) 0 0;
    color: #c00000;
    font-weight: 600;
  }
</style>
