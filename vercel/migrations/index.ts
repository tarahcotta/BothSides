import * as migration_20261209_230806_initial from './20261209_230806_initial';
import * as migration_20261209_235305_case_edits_and_revisions from './20261209_235305_case_edits_and_revisions';
import * as migration_20261210_003655_evidence_descriptions from './20261210_003655_evidence_descriptions';
import * as migration_20261210_003910_edit_reason from './20261210_003910_edit_reason';
import * as migration_20261210_004325_reports_moderation_reviewer_privacy from './20261210_004325_reports_moderation_reviewer_privacy';
import * as migration_20261210_003655_evidence_descriptions from './20261210_003655_evidence_descriptions';
import * as migration_20261210_032547_reviewer_replies from './20261210_032547_reviewer_replies';

export const migrations = [
  {
    up: migration_20261209_230806_initial.up,
    down: migration_20261209_230806_initial.down,
    name: '20261209_230806_initial',
  },
  {
    up: migration_20261209_235305_case_edits_and_revisions.up,
    down: migration_20261209_235305_case_edits_and_revisions.down,
    name: '20261209_235305_case_edits_and_revisions',
  },
  {
    up: migration_20261210_003655_evidence_descriptions.up,
    down: migration_20261210_003655_evidence_descriptions.down,
    name: '20261210_003655_evidence_descriptions',
  },
  {
    up: migration_20261210_003910_edit_reason.up,
    down: migration_20261210_003910_edit_reason.down,
    name: '20261210_003910_edit_reason',
  },
  {
    up: migration_20261210_004325_reports_moderation_reviewer_privacy.up,
    down: migration_20261210_004325_reports_moderation_reviewer_privacy.down,
    name: '20261210_004325_reports_moderation_reviewer_privacy',
    name: '20261210_004325_reports_moderation_reviewer_privacy'
    up: migration_20261210_003655_evidence_descriptions.up,
    down: migration_20261210_003655_evidence_descriptions.down,
    name: '20261210_003655_evidence_descriptions',
  },
  {
    up: migration_20261210_032547_reviewer_replies.up,
    down: migration_20261210_032547_reviewer_replies.down,
    name: '20261210_032547_reviewer_replies'
  },
];
