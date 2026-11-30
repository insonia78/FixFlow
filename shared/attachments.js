export const MAX_ATTACHMENT_SIZE = 4 * 1024 * 1024;

export function validateAttachment(file) {
  if (file && file.size > MAX_ATTACHMENT_SIZE) {
    throw new Error('Attachments must be 4 MiB or smaller.');
  }
}
