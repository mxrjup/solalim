/** Parity pages and links stay hidden until the parity release (P00). Read at build time. */
export const parityEnabled = import.meta.env.VITE_FEATURE_PARITE === 'true'
