import * as migration_20261209_230806_initial from './20261209_230806_initial';
import * as migration_20261209_235305_case_edits_and_revisions from './20261209_235305_case_edits_and_revisions';
import * as migration_20261210_003655_evidence_descriptions from './20261210_003655_evidence_descriptions';
import * as migration_20261210_004325_reports_moderation_reviewer_privacy from './20261210_004325_reports_moderation_reviewer_privacy';
import * as migration_20261210_032547_reviewer_replies from './20261210_032547_reviewer_replies';
import * as migration_20261210_032942_edit_reason from './20261210_032942_edit_reason';
import * as migration_20261210_175949_tone_edited from './20261210_175949_tone_edited';
import * as migration_20261210_181029_evidence_source from './20261210_181029_evidence_source';
import * as migration_20261210_183325_record_checks from './20261210_183325_record_checks';
import * as migration_20261210_185445_email_login_codes from './20261210_185445_email_login_codes';
import * as migration_20261211_185018_case_timeline_and_date_checks from './20261211_185018_case_timeline_and_date_checks';
import * as migration_20261211_212314_case_owner_unpublish from './20261211_212314_case_owner_unpublish';
import * as migration_20261211_220000_file_visibility_follows_case from './20261211_220000_file_visibility_follows_case';
import * as migration_20261211_220036_owner_email_notices from './20261211_220036_owner_email_notices';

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
    up: migration_20261210_004325_reports_moderation_reviewer_privacy.up,
    down: migration_20261210_004325_reports_moderation_reviewer_privacy.down,
    name: '20261210_004325_reports_moderation_reviewer_privacy',
  },
  {
    up: migration_20261210_032547_reviewer_replies.up,
    down: migration_20261210_032547_reviewer_replies.down,
    name: '20261210_032547_reviewer_replies',
  },
  {
    up: migration_20261210_032942_edit_reason.up,
    down: migration_20261210_032942_edit_reason.down,
    name: '20261210_032942_edit_reason',
  },
  {
    up: migration_20261210_175949_tone_edited.up,
    down: migration_20261210_175949_tone_edited.down,
    name: '20261210_175949_tone_edited',
  },
  {
    up: migration_20261210_181029_evidence_source.up,
    down: migration_20261210_181029_evidence_source.down,
    name: '20261210_181029_evidence_source',
  },
  {
    up: migration_20261210_183325_record_checks.up,
    down: migration_20261210_183325_record_checks.down,
    name: '20261210_183325_record_checks',
  },
  {
    up: migration_20261210_185445_email_login_codes.up,
    down: migration_20261210_185445_email_login_codes.down,
    name: '20261210_185445_email_login_codes',
  },
  {
    up: migration_20261211_185018_case_timeline_and_date_checks.up,
    down: migration_20261211_185018_case_timeline_and_date_checks.down,
    name: '20261211_185018_case_timeline_and_date_checks',
  },
  {
    up: migration_20261211_212314_case_owner_unpublish.up,
    down: migration_20261211_212314_case_owner_unpublish.down,
    name: '20261211_212314_case_owner_unpublish',
  },
  {
    up: migration_20261211_220000_file_visibility_follows_case.up,
    down: migration_20261211_220000_file_visibility_follows_case.down,
    name: '20261211_220000_file_visibility_follows_case',
  },
  {
    up: migration_20261211_220036_owner_email_notices.up,
    down: migration_20261211_220036_owner_email_notices.down,
    name: '20261211_220036_owner_email_notices',
  },
];
