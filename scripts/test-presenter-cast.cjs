const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
for(const p of ["components/quiz/quiz-screen.tsx","components/duel-arena.tsx","components/quiz/result-screen.tsx","components/quiz/duel-result-screen.tsx","app/competicao/page.tsx","app/jogar/competitivo/page.tsx"]){
  const s=read(p);assert(!s.includes('MatchPresenter'),p+' still mounts presenter');assert(!s.includes('usePresenterPrefetch'),p+' still prefetches speech')
}
assert(!read('components/settings/GamePreferenceSync.tsx').includes('installPresenterAudioUnlock'))
assert(!read('components/competition/Host.tsx').includes('APRESENTADOR'))
assert(read('app/api/presenter/speech/route.ts').includes('status:410'))
assert(read('components/quiz/match-presenter.tsx').includes('return null'))
console.log('Verified: presenter retired across gameplay, results and competition; no automatic voice prefetch.')
