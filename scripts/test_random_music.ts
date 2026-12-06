/** Legacy script name: verify the official single continuous soundtrack. */
import assert from 'node:assert/strict'
import { BGM_PLAYLIST } from '../context/AudioContext'
import { MATCH_BED, MATCH_THEME_NAME, matchMusicScale } from '../lib/match-presentation'
assert.equal(BGM_PLAYLIST.length, 1)
assert.equal(BGM_PLAYLIST[0], MATCH_BED)
assert.equal(MATCH_THEME_NAME,'Pulso da Nação')
assert.equal(matchMusicScale('quiet'),0)
assert(matchMusicScale('locking')<matchMusicScale('thinking'))
assert(matchMusicScale('urgent')>matchMusicScale('thinking'))
console.log('PASS: single official continuous theme, stage-responsive mixing.')
