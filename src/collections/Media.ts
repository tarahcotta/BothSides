import type { CollectionConfig } from 'payload'
import { isPayloadAdmin } from '../lib/access'

import { createFolderField, createTagField } from 'payload'

export const Media: CollectionConfig = {
  slug: 'media',
  // Business owners are logged-in Payload users too, so writes must check
  // for an admin explicitly rather than rely on Payload's "any user" default.
  access: {
    read: () => true,
    create: isPayloadAdmin,
    update: isPayloadAdmin,
    delete: isPayloadAdmin,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    createFolderField({ relationTo: 'folders' }),
    createTagField({ relationTo: 'tags' }),
  ],
  upload: true,
}
