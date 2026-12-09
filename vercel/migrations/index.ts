import * as migration_20261209_230256_initial from './20261209_230256_initial';

export const migrations = [
  {
    up: migration_20261209_230256_initial.up,
    down: migration_20261209_230256_initial.down,
    name: '20261209_230256_initial'
  },
];
