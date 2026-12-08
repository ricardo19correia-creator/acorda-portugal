'use client'
import {useEffect} from 'react'
import {warmPresenterLines} from '@/lib/presenter-audio'
import {useGamePreference} from '@/components/settings/GamePreferenceSync'
import {presenterIntro} from '@/lib/presenter'
/** Preload only questions already present on this client; competitive server
 * modes must never disclose the next round early. */
export function usePresenterPrefetch(current?:string,next?:string,round=0){
  const voice=useGamePreference('voices')
  useEffect(()=>{
    if(!voice)return
    warmPresenterLines([...(presenterIntro(round)?[presenterIntro(round)!]:[]),current||'',next||''])
  },[current,next,round,voice])
}
