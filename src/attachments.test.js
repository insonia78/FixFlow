import { describe, expect, it } from 'vitest';
import { MAX_ATTACHMENT_SIZE, validateAttachment } from '../shared/attachments.js';

describe('attachment size validation', () => {
  it('accepts the limit and rejects an attachment one byte larger', () => {
    expect(() => validateAttachment({ size: MAX_ATTACHMENT_SIZE })).not.toThrow();
    expect(() => validateAttachment({ size: MAX_ATTACHMENT_SIZE + 1 })).toThrow(
      'Attachments must be 4 MiB or smaller.'
    );
  });
});
