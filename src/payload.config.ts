import path from 'path'
import { buildFigmaConfig } from '@payloadcms/figma'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { en as adminLanguage } from '@payloadcms/translations/languages/en'
import type { Config } from 'payload'
import { fileURLToPath } from 'url'
import { Admins } from './collections/Admins'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import { BusinessProfiles } from './collections/BusinessProfiles'
import { Cases } from './collections/Cases'
import { EvidenceFiles } from './collections/EvidenceFiles'
import { Users } from './collections/Users'
import { ReviewerResponses } from './collections/ReviewerResponses'
import { CaseReports } from './collections/CaseReports'
import { RecordChecks } from './collections/RecordChecks'
import { DateChecks } from './collections/DateChecks'
import { EmailLoginCodes } from './collections/EmailLoginCodes'
import { OwnerNotices } from './collections/OwnerNotices'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// Shared by both hosts. Add collections, globals and plugins here.
const appConfig = {
  admin: {
    user: Admins.slug,
    constrainWidth: true,
    dashboard: {
      widgets: [],
      defaultLayout: [
        { widgetSlug: 'activity', width: 'full' },
        { widgetSlug: 'collections', width: 'full' },
      ],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  i18n: {
    fallbackLanguage: 'en',
    supportedLanguages: { 'en': adminLanguage },
  },
  collections: [Admins, Users, Media, Folders, Tags, BusinessProfiles, Cases, EvidenceFiles, ReviewerResponses, CaseReports, RecordChecks, DateChecks, EmailLoginCodes, OwnerNotices],
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  localization: {
    locales: [{ code: 'en', label: 'English' }],
    fallback: true,
    defaultLocale: 'en',
  },
  plugins: [mcpPlugin({})],
} satisfies Omit<Config, 'db' | 'secret'>

// Figma Make provides the database, storage and secret. Vercel has no Figma
// backend, so it uses Neon Postgres + Vercel Blob instead (src/payload.standalone.ts).
const runsOutsideFigma =
  process.env.VERCEL === '1' || process.env.PAYLOAD_STANDALONE === 'true'

export default runsOutsideFigma
  ? import('./payload.standalone').then(({ buildStandaloneConfig }) =>
      buildStandaloneConfig(appConfig),
    )
  : buildFigmaConfig({ ...appConfig, figma: {} })
