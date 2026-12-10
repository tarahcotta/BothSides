import * as migration_20261209_230806_initial from './20261209_230806_initial';
import * as migration_20261209_235305_case_edits_and_revisions from './20261209_235305_case_edits_and_revisions';
import * as migration_20261210_003655_evidence_descriptions from './20261210_003655_evidence_descriptions';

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
    name: '20261210_003655_evidence_descriptions'
  },
];
