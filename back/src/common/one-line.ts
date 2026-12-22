/** A name typed by a user goes on one line of an e-mail: no line break to fake a paragraph or a link. */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
