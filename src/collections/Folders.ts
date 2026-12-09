import type { CollectionConfig } from 'payload'
import { isPayloadAdmin } from '../lib/access'

export const Folders: CollectionConfig = {
  slug: 'folders',
  access: {
    read: isPayloadAdmin,
    create: isPayloadAdmin,
    update: isPayloadAdmin,
    delete: isPayloadAdmin,
  },
  admin: {
    useAsTitle: 'name',
  },
  folders: true,
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
  ],
}
