import * as migration_20261209_230806_initial from './20261209_230806_initial';
import * as migration_20261209_235305_case_edits_and_revisions from './20261209_235305_case_edits_and_revisions';
import * as migration_20261210_003910_edit_reason from './20261210_003910_edit_reason';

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
    up: migration_20261210_003910_edit_reason.up,
    down: migration_20261210_003910_edit_reason.down,
    name: '20261210_003910_edit_reason'
  },
];
