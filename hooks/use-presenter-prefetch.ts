'use client'
import {useEffect} from 'react'
import {warmPresenterLines} from '@/lib/presenter-audio'
import {useGamePreference} from '@/components/settings/GamePreferenceSync'
import {PRESENTER_WELCOME} from '@/lib/presenter'
/** Preload only questions already present on this client; competitive server
 * modes must never disclose the next round early. */
export function usePresenterPrefetch(current?:string,next?:string,opening=false){
  const voice=useGamePreference('voices')
  useEffect(()=>{
    if(!voice)return
    warmPresenterLines([...(opening?[PRESENTER_WELCOME]:[]),current||'',next||''])
  },[current,next,opening,voice])
}
