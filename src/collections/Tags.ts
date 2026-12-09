import type { CollectionConfig } from 'payload'
import { isPayloadAdmin } from '../lib/access'

export const Tags: CollectionConfig = {
  slug: 'tags',
  access: {
    read: isPayloadAdmin,
    create: isPayloadAdmin,
    update: isPayloadAdmin,
    delete: isPayloadAdmin,
  },
  admin: {
    useAsTitle: 'name',
  },
  tags: true,
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
  ],
}
